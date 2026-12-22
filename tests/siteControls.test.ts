import { expect, test } from 'bun:test';
import { resolve } from 'node:path';
import { runInNewContext } from 'node:vm';

// Exercise the shipped script and generated color helpers with the real page
// markup. Only the small set of DOM APIs needed by the controls is simulated.
const docs = resolve(import.meta.dir, '../docs');
const html = await Bun.file(resolve(docs, 'index.html')).text();
const origin = 'https://example.test/';
const build = await Bun.build({
  target: 'browser', format: 'iife', entrypoints: [resolve(docs, 'app.min.js')],
  define: { 'import.meta.url': JSON.stringify(origin + 'app.min.js') },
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
  style = { backgroundColor: '', setProperty() {} };
  disabled = false;
  checked: boolean;
  hidden: boolean;
  focused = false;
  open = false;
  clientWidth = 640;
  scrollLeft = 0;
  textContent = '';
  title = '';
  value: string;
  max: string;

  constructor(readonly attributes = new Map<string, string>()) {
    this.value = attributes.get('value') ?? '';
    this.max = attributes.get('max') ?? '';
    this.checked = attributes.has('checked');
    this.hidden = attributes.has('hidden');
    for (const [name, value] of attributes) {
      if (!name.startsWith('data-')) continue;
      const key = name.slice(5).replaceAll(/-([a-z])/g, (_, letter: string) => letter.toUpperCase());
      this.dataset[key] = value;
    }
  }
  get firstChild() { return this.children[0]; }
  get lastChild() { return this.children.at(-1); }
  append(...items: Control[]) { this.children.push(...items); }
  replaceChildren(...items: Control[]) { this.children = items; }
  getContext() { return null; }
  select() {}
  focus() { this.focused = true; }
  showModal() { this.open = true; }
  close() { this.open = false; this.send('close'); }
  scrollTo({ left }: { left: number }) { this.scrollLeft = left; this.send('scroll'); }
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
    IntersectionObserver: class {
      constructor(readonly report: (entries: object[]) => void) {}
      observe(target: Control) { observations.push(() => this.report([{ target, isIntersecting: true }])); }
    },
    window: {
      requestAnimationFrame(callback: () => void) { frame = callback; return 1; },
      setTimeout() { return 1; },
    },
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

test('hero presets link the code preview to the converter by click and arrow key', () => {
  const page = openPage();
  const preview = page.get('[data-live-code]');
  const field = page.get('[data-format-input="oklch"]');
  const cherry = page.get('[data-editor] [data-preset="cherry"]');
  const slate = page.get('[data-editor] [data-preset="slate"]');
  slate.send('click');
  expect(slate.getAttribute('aria-pressed')).toBe('true');
  expect(cherry.getAttribute('aria-pressed')).toBe('false');
  expect(field.value).toBe('oklch(52% 0.03 255 / 88%)');
  expect(preview.textContent).toBe(field.value);
  expect(page.get('[data-code-swatch]').style.backgroundColor).toBe(field.value);
  slate.send('keydown', 'ArrowRight');
  expect(cherry.focused).toBe(true);
  expect(cherry.getAttribute('aria-pressed')).toBe('true');
  expect(page.get('[data-live-hex]').textContent).toBe('#ff0000');
  expect(preview.title).toBe(field.value);
});

test('swiping changes the preset once, while vertical drags keep the current color', () => {
  const page = openPage();
  const editor = page.get('[data-editor]');
  const start = { button: 0, isPrimary: true, pointerId: 1, clientX: 90, clientY: 10 };
  editor.events.get('pointerdown')!(start);
  editor.events.get('pointerup')!({ ...start, clientX: 45, clientY: 100 });
  expect(page.get('[data-preset="cherry"]').getAttribute('aria-pressed')).toBe('true');
  editor.events.get('pointerdown')!(start);
  editor.events.get('pointerup')!({ ...start, clientX: 20 });
  expect(page.get('[data-preset="lagoon"]').getAttribute('aria-pressed')).toBe('true');
  let suppressed = false;
  editor.events.get('click')!({ detail: 1, stopPropagation() { suppressed = true; } });
  expect(suppressed).toBe(true);
});

test('lightness deltas agree with the displayed channel values', () => {
  const page = openPage();
  const rows = page.get('[data-lightness-table]').children;
  const values = rows.map(row => row.children[2]!.textContent.split(' ').map(Number));
  for (const [index, row] of rows.entries()) {
    if (index === 0) continue;
    const displayed = row.children[3]!.textContent.split(' ').map(Number);
    const expected = values[index]!.map((value, channel) => value - values[index - 1]![channel]!);
    expect(displayed).toEqual(expected);
  }
});

test('ambient color can be turned off across edits and turned back on', () => {
  const page = openPage();
  const toggle = page.get('[data-ambient-toggle]');
  const glow = page.get('[data-living-glow]');
  toggle.checked = false;
  toggle.send('change');
  page.enter('hex', '#0000ff');
  page.paint();
  expect(glow.hidden).toBe(true);
  toggle.checked = true;
  toggle.send('change');
  expect(glow.hidden).toBe(false);
  expect(page.get('[data-live-hex]').textContent).toBe('#0000ff');
});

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
  expect(page.get('[data-live-code]').title).toBe(literal);
  expect(page.get('[data-shared-color]').textContent).toBe(literal);
  expect(page.get('[data-lightness-table]').children).toHaveLength(11);
});

test('Copy CSS places the sRGB fallback before the authored wide-gamut value', async () => {
  const page = openPage();
  const original = 'oklch(60% 0.51 245 / 75%)';
  page.enter('oklch', original);
  await page.get('[data-copy-snippet]').send('click');
  const rgb = page.get('[data-format-input="rgb"]').value;
  expect(rgb).toMatch(/^rgb\(.+ \/ 75%\)$/);
  expect(page.copied()).toBe(page.get('[data-fallback-css]').textContent);
  const declarations = [...page.copied().matchAll(/\bcolor:\s*([^;]+);/g)].map(match => match[1]);
  expect(declarations).toEqual([rgb, original]);
});

test('invalid drafts block copy and sharing until Escape or a new preset', () => {
  const page = openPage();
  const input = page.enter('hex', '#12');
  const actions = page.all('[data-copy-format], [data-share], [data-copy-scale], [data-copy-snippet]');
  expect(actions.every(button => button.disabled)).toBe(true);
  input.send('keydown', 'Escape');
  expect(input.value).toBe('#ff0000');
  expect(actions.some(button => button.disabled)).toBe(false);
  page.enter('hex', '#12');
  page.get('[data-preset="lagoon"]').send('click');
  expect(actions.some(button => button.disabled)).toBe(false);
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

test('screenshot gallery tracks slide navigation and returns focus on close', () => {
  const page = openPage();
  const trigger = page.get('#install [data-open-screenshots]');
  const dialog = page.get('dialog#extension-screenshots');
  const next = page.get('[data-next-screenshot]');
  const previous = page.get('[data-previous-screenshot]');
  const status = page.get('[data-screenshot-position]');
  const slides = page.all('#screenshots-track figure');
  expect(slides.length).toBeGreaterThan(1);
  trigger.send('click');
  expect(dialog.open).toBe(true);
  next.send('click');
  expect(status.textContent).toBe(`2 of ${slides.length}`);
  expect(slides[0]!.getAttribute('aria-hidden')).toBe('true');
  expect(slides[1]!.getAttribute('aria-hidden')).toBe('false');
  previous.send('click');
  expect(status.textContent).toBe(`1 of ${slides.length}`);
  expect(previous.getAttribute('aria-disabled')).toBe('true');
  dialog.send('keydown', 'ArrowRight');
  expect(status.textContent).toBe(`2 of ${slides.length}`);
  page.get('[data-close-screenshots]').send('click');
  expect(dialog.open).toBe(false);
  expect(trigger.focused).toBe(true);
});
