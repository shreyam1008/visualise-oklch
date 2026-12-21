import { expect, test } from 'bun:test';
import { resolve } from 'node:path';
import { runInNewContext } from 'node:vm';

// Exercise the shipped script and generated color helpers with the real page
// markup. Only the small set of DOM APIs needed by the controls is simulated.
const docs = resolve(import.meta.dir, '../docs');
const html = await Bun.file(resolve(docs, 'index.html')).text();
const origin = 'https://example.test/';
const build = await Bun.build({
  target: 'browser', format: 'iife', entrypoints: [resolve(docs, 'app.js')],
  define: { 'import.meta.url': JSON.stringify(origin + 'app.js') },
  plugins: [{
    name: 'static-cache-keys',
    setup(builder) {
      builder.onResolve({ filter: /\.js\?/ }, args => ({ path: resolve(args.resolveDir, args.path.split('?')[0]!) }));
    },
  }],
});
const script = await build.outputs[0]!.text();

class Control {
  children: Control[] = [];
  dataset: Record<string, string> = {};
  events = new Map<string, (event: object) => unknown>();
  style = { setProperty() {} };
  parentElement = { style: {} };
  classList = { toggle() {} };
  disabled = false;
  hidden = false;
  textContent = '';
  value: string;
  max: string;

  constructor(readonly attributes = new Map<string, string>()) {
    this.value = attributes.get('value') ?? '';
    this.max = attributes.get('max') ?? '';
    for (const [name, value] of attributes) {
      if (!name.startsWith('data-')) continue;
      const key = name.slice(5).replaceAll(/-([a-z])/g, (_, letter: string) => letter.toUpperCase());
      this.dataset[key] = value;
    }
  }
  get id() { return this.attributes.get('id'); }
  get firstChild() { return this.children[0]; }
  get lastChild() { return this.children.at(-1); }
  append(...items: Control[]) { this.children.push(...items); }
  replaceChildren(...items: Control[]) { this.children = items; }
  getContext() { return null; }
  select() {}
  setAttribute(key: string, value: string) { this.attributes.set(key, value); }
  getAttribute(key: string) { return this.attributes.get(key); }
  removeAttribute(key: string) { this.attributes.delete(key); }
  addEventListener(event: string, fn: (event: object) => unknown) { this.events.set(event, fn); }
  send(event: string, key?: string) {
    const handler = this.events.get(event);
    if (!handler) throw new Error(`No ${event} handler on ${JSON.stringify(this.dataset)}`);
    return handler({ key, preventDefault() {} });
  }
}

function markup() {
  const nodes: Control[] = [];
  const matches = new Map<string, Control[]>();
  const page = new HTMLRewriter().on('*', {
    element(element) {
      element.setAttribute('test-index', String(nodes.length));
      nodes.push(new Control(new Map(element.attributes)));
    },
  }).transform(html);
  function querySelectorAll(selector: string) {
    const cached = matches.get(selector);
    if (cached) return cached;
    const list: Control[] = [];
    new HTMLRewriter().on(selector, {
      element(element) { list.push(nodes[Number(element.getAttribute('test-index'))]!); },
    }).transform(page);
    matches.set(selector, list);
    return list;
  }
  function querySelector(selector: string) {
    const list = querySelectorAll(selector);
    if (list.length !== 1) throw new Error(`Expected one ${selector}, found ${list.length}`);
    return list[0]!;
  }
  return { querySelectorAll, querySelector };
}

function openPage(url = origin, clipboardAvailable = true) {
  const { querySelectorAll, querySelector } = markup();
  const observations: (() => void)[] = [];
  let frame: (() => void) | undefined;
  let clipboard = '';
  const document = {
    querySelectorAll, querySelector, documentElement: new Control(), addEventListener() {},
    createElement: () => new Control(), createDocumentFragment: () => new Control(),
  };
  const clipboardApi = { writeText(text: string) { clipboard = text; } };
  runInNewContext(script, {
    document, URL, URLSearchParams, location: new URL(url),
    navigator: { clipboard: clipboardAvailable ? clipboardApi : undefined },
    ResizeObserver: class { observe() {} },
    IntersectionObserver: class {
      constructor(readonly report: (entries: object[]) => void) {}
      observe(target: Control) { observations.push(() => this.report([{ target, isIntersecting: true }])); }
    },
    window: { requestAnimationFrame(callback: () => void) { frame = callback; return 1; } },
    cancelAnimationFrame() { frame = undefined; }, setTimeout() {}, clearTimeout() {},
  });
  function paint() {
    const callback = frame;
    frame = undefined;
    callback?.();
  }
  for (const notify of observations) notify();
  paint();
  return {
    get: querySelector, all: querySelectorAll, paint, copied: () => clipboard,
    enter(format: string, text: string) {
      const input = querySelector(`[data-format-input="${format}"]`);
      input.value = text;
      input.send('input');
      return input;
    },
  };
}

test('all six formats copy the edited color, even before its scheduled paint', async () => {
  const page = openPage();
  const formats = ['oklch', 'hex', 'rgb', 'hsl', 'hwb', 'oklab'];
  expect(page.all('[data-format-input]')).toHaveLength(formats.length);
  expect(page.all('[data-copy-format]')).toHaveLength(formats.length);
  page.enter('hex', '#0000ff');
  for (const format of formats) {
    await page.get(`[data-copy-format="${format}"]`).send('click');
    expect(page.copied()).toBe(page.get(`[data-format-input="${format}"]`).value);
  }
  const literal = page.get('[data-format-input="oklch"]').value;
  page.enter('oklch', literal);
  page.paint();
  expect(page.get('[data-live-hex]').textContent).toBe('#0000ff');
  expect(page.get('[data-shared-color]').textContent).toBe(literal);
  expect(page.get('[data-lightness-table]').children).toHaveLength(11);
});

test('invalid drafts block copy and sharing until Escape or a new preset', () => {
  const page = openPage();
  const input = page.enter('hex', '#12');
  const actions = page.all('[data-copy-format], [data-share], [data-copy-scale]');
  expect(actions.every(button => button.disabled)).toBe(true);
  input.send('keydown', 'Escape');
  expect(input.value).toBe('#ff0000');
  expect(actions.some(button => button.disabled)).toBe(false);
  page.enter('hex', '#12');
  page.get('[data-preset="lagoon"]').send('click');
  expect(input.getAttribute('aria-invalid')).toBeUndefined();
  expect(input.value).toBe(page.get('[data-live-hex]').textContent);
});

test('share reopens a wide-gamut color with alpha and exports the current scale', async () => {
  const page = openPage(origin + '?unrelated=1');
  const color = 'oklch(60% 0.51 245 / 75%)';
  page.enter('oklch', color);
  await page.get('[data-share]').send('click');
  const url = new URL(page.copied());
  expect(url.hash).toBe('#playground');
  expect([...url.searchParams.keys()]).toEqual(['color']);
  const reopened = openPage(url.href);
  expect(reopened.get('[data-format-input="oklch"]').value).toBe(color);
  expect(reopened.get('[data-token-cloud]').children).toHaveLength(11);
  for (const [format, header] of [['theme', '@theme'], ['css', ':root']] as const) {
    await reopened.get(`[data-copy-scale="${format}"]`).send('click');
    expect(reopened.copied()).toStartWith(header);
    expect(reopened.copied().match(/--color-brand-\d+: oklch\(.* 245 \/ 75%\);/g)).toHaveLength(11);
  }
});

test('sharing preserves the alpha byte at a rounding boundary and respects the opacity slider', async () => {
  const page = openPage();
  // Converting this fraction to percent and back can round 7.5 down to 7.
  page.enter('oklch', `oklch(0% 0 0 / ${7.5 / 255})`);
  await page.get('[data-share]').send('click');
  const reopened = openPage(page.copied());
  expect(reopened.get('[data-format-input="hex"]').value).toBe('#00000008');
  const slider = reopened.get('[data-channel="alpha"]');
  slider.value = '50';
  slider.send('input');
  await reopened.get('[data-copy-format="hex"]').send('click');
  expect(reopened.copied()).toBe('#00000080');
});

test('keyboard changes link the graph, gamut map and converter without a worker or clipboard', async () => {
  const page = openPage(origin, false);
  page.enter('oklch', 'oklch(40% 0.08 130)');
  page.paint();
  page.get('[data-hue-wheel]').send('keydown', 'ArrowRight');
  page.get('[data-gamut-map]').send('keydown', 'ArrowUp');
  page.paint();
  expect(Number(page.get('#lab-lightness').value)).toBe(41);
  await page.get('[data-copy-format="oklch"]').send('click');
  expect(page.get('[data-manual-copy]').hidden).toBe(false);
  expect(page.get('[data-manual-copy]').value).toBe('oklch(41% 0.08 131)');
});

test('background contrast reflects opacity and the selected foreground', () => {
  const page = openPage();
  const bg = page.get('[data-background]');
  const score = page.get('[data-contrast]');
  page.enter('hex', '#000000');
  page.paint();
  expect(score.textContent).toContain('21.00');
  page.enter('hex', '#00000000');
  page.paint();
  expect(score.textContent).toContain('1.00');
  expect(score.textContent).toContain('Fail');
  page.enter('hex', '#ffffff');
  page.paint();
  bg.value = '#000000';
  bg.send('input');
  expect(score.textContent).toContain('21.00');
});
