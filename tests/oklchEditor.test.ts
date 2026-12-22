import { beforeEach, expect, mock, test } from 'bun:test';
import type * as vscode from 'vscode';
import { parseOklch, oklchToSrgb, rgbToHex } from '../src/color';

class Position {
  constructor(readonly line: number, readonly character: number) {}
}
class Range {
  constructor(readonly start: Position, readonly end: Position) {}
}
class Disposable {
  constructor(readonly dispose: () => void) {}
}
let invoke: (target?: { uri: string; version: number; offset: number; source: string }) => void;
let installedPath: string;
let convert: () => Promise<void>;
let receive: (message: unknown) => Promise<void>;
let source = '';
let disposed: () => void;
let editCount = 0;
let editOptions: unknown;
let rejectEdit = false;
let panelCount = 0;
const messages: { type: string; source?: string; text?: string; count?: number }[] = [];
const document = {
  uri: { toString: () => 'file:///palette.json' },
  version: 1, lineCount: 1, isClosed: false,
  offsetAt: (position: Position) => position.character,
  positionAt: (offset: number) => new Position(0, offset),
  lineAt: () => ({ range: new Range(new Position(0, 0), new Position(0, source.length)) }),
  getText: (range?: Range) => range ? source.slice(range.start.character, range.end.character) : source,
};
function cursor(offset: number, length = 0) {
  const start = new Position(0, offset);
  const end = new Position(0, offset + length);
  return { start, end, active: end, isEmpty: length === 0 };
}
let selections: ReturnType<typeof cursor>[] = [];
const editor = {
  get selections() {
    return selections.length > 0 ? selections : [cursor(editor.selection.active.character)];
  },
  document, selection: { active: new Position(0, 18) },
  edit: (callback: (builder: { replace: (range: Range, text: string) => void }) => void, options: unknown) => {
    editCount += 1; editOptions = options;
    if (rejectEdit) { return Promise.resolve(false); }
    callback({ replace: (range, text) => { source = source.slice(0, range.start.character) + text + source.slice(range.end.character); } });
    document.version += 1;
    return Promise.resolve(true);
  },
};
mock.module('vscode', () => ({
  Position, Range, Disposable,
  MarkdownString: class { value = ''; appendMarkdown(text: string) { this.value += text; } },
  Hover: class { constructor(readonly contents: unknown, readonly range: Range) {} },
  ViewColumn: { Beside: 2 }, Uri: { joinPath: (_uri: unknown, ...paths: string[]) => paths.join('/') },
  workspace: { getConfiguration: () => ({ get: (_key: string, fallback: unknown) => fallback }) },
  commands: { registerCommand: (id: string, callback: () => Promise<void>) => {
    if (id === 'visualiseOklch.editColor') invoke = callback;
    if (id === 'visualiseOklch.convertToOklch') convert = callback;
    return new Disposable(() => {});
  } },
  window: {
    activeTextEditor: editor,
    visibleTextEditors: [editor],
    showInformationMessage: () => {},
    createWebviewPanel: () => { panelCount += 1; return ({
      dispose: () => disposed?.(), onDidDispose: (callback: () => void) => { disposed = callback; },
      webview: {
        cspSource: 'test:', asWebviewUri: (uri: string) => uri, html: '',
        onDidReceiveMessage: (callback: typeof receive) => { receive = callback; return new Disposable(() => {}); },
        postMessage: (message: typeof messages[number]) => { messages.push(message); return Promise.resolve(true); },
      },
    }); },
  },
}));
const { registerOklchEditor, provideOklchHover } = await import('../src/oklchEditor');
beforeEach(() => {
  selections = [];
  source = '--brand: oklch(62% 0.35 260 / 80%);';
  document.version = 1; document.isClosed = false;
  editCount = 0; rejectEdit = false; messages.length = 0;
  installedPath = '';
  registerOklchEditor({
    extensionUri: {},
    asAbsolutePath(path: string) {
      installedPath = path;
      return `${import.meta.dir}/../${path}`;
    },
  } as vscode.ExtensionContext);
  invoke();
});
const color = { lightness: 0.62, chroma: 0.2, hueDegrees: 260, alpha: 0.8 };

test('resolves the picker template from the installed extension', () => {
  expect(installedPath).toBe('media/picker.html');
});

test('apply makes one precise undoable edit and tracks its new range', async () => {
  await receive({ type: 'ready' });
  expect(messages[0]?.source).toBe('oklch(62% 0.35 260 / 80%)');
  await receive({ type: 'apply', color });
  expect(source).toBe('--brand: oklch(62% 0.2 260 / 80%);');
  expect(editCount).toBe(1);
  expect(editOptions).toEqual({ undoStopBefore: true, undoStopAfter: true });
  await receive({ type: 'apply', color: { ...color, alpha: 1 } });
  expect(source).toBe('--brand: oklch(62% 0.2 260);');
  expect(messages.at(-1)?.type).toBe('applied');
});

test('intervening document edits cannot be overwritten', async () => {
  document.version += 1;
  source = `/* other edit */ ${source}`;
  await receive({ type: 'apply', color });
  expect(editCount).toBe(0);
  expect(messages.at(-1)?.type).toBe('error');
  expect(source).toContain('/* other edit */');
});

test('no-op, malformed, and concurrent messages cannot create extra edits', async () => {
  await receive({ type: 'apply', color: { ...color, chroma: 0.35 } });
  expect(editCount).toBe(0);
  await receive({ type: 'apply', color: { ...color, alpha: Infinity } });
  expect(editCount).toBe(0);
  await Promise.all([receive({ type: 'apply', color }), receive({ type: 'apply', color })]);
  expect(editCount).toBe(1);
});

test('failed edits report failure and leave original source intact', async () => {
  rejectEdit = true;
  await receive({ type: 'apply', color });
  expect(source).toBe('--brand: oklch(62% 0.35 260 / 80%);');
  expect(messages.at(-1)?.type).toBe('error');
});

test('hover action targets the hovered color instead of the cursor', async () => {
  source = 'oklch(50% 0.1 10) oklch(70% 0.2 200)';
  editor.selection.active = new Position(0, 3);
  selections = [cursor(3), cursor(25)];
  const hover = provideOklchHover(document as unknown as vscode.TextDocument, new Position(0, 25) as vscode.Position, { isCancellationRequested: false } as vscode.CancellationToken);
  const markdown = hover?.contents as unknown as { value: string; isTrusted: unknown };
  expect(markdown.isTrusted).toEqual({ enabledCommands: ['visualiseOklch.editColor'] });
  const encoded = markdown.value.match(/editColor\?([^)]*)/)?.[1];
  const [target] = JSON.parse(decodeURIComponent(encoded!));
  invoke(target);
  await receive({ type: 'ready' });
  expect(messages.at(-1)?.source).toBe('oklch(70% 0.2 200)');
  expect(messages.at(-1)?.count).toBe(1);
  await receive({ type: 'apply', color });
  expect(source).toBe('oklch(50% 0.1 10) oklch(62% 0.2 260 / 80%)');
  editor.selection.active = new Position(0, 18);
});

test('hover is absent outside colors and when cancelled', () => {
  const doc = document as unknown as vscode.TextDocument;
  expect(provideOklchHover(doc, new Position(0, 0) as vscode.Position, { isCancellationRequested: false } as vscode.CancellationToken)).toBeUndefined();
  expect(provideOklchHover(doc, new Position(0, 18) as vscode.Position, { isCancellationRequested: true } as vscode.CancellationToken)).toBeUndefined();
});

test('stale hover links cannot open a picker for shifted content', () => {
  const before = panelCount;
  const target = { uri: document.uri.toString(), version: document.version, offset: 9, source: 'oklch(62% 0.35 260 / 80%)' };
  document.version += 1;
  invoke(target);
  expect(panelCount).toBe(before);
  invoke({ ...target, version: document.version, source: 'oklch(0% 0 0)' });
  expect(panelCount).toBe(before);
});

test('multi-edit changes only edited channels, rebases offsets and keeps primary cursor order', async () => {
  source = 'oklch(31% 25% .5turn / 60%); OKLCH(62% .35 260 / 80%)';
  selections = [cursor(source.indexOf('260')), cursor(1), cursor(2)];
  invoke();
  await receive({ type: 'ready' });
  expect(messages.at(-1)?.count).toBe(2);
  expect(messages.at(-1)?.source).toBe('OKLCH(62% .35 260 / 80%)');
  await receive({ type: 'apply', color });
  expect(source).toBe('oklch(31% 50% .5turn / 60%); OKLCH(62% 0.2 260 / 80%)');
  expect(editCount).toBe(1);
  expect(editOptions).toEqual({ undoStopBefore: true, undoStopAfter: true });
  await receive({ type: 'apply', color: { ...color, hueDegrees: 90, alpha: 1 } });
  expect(source).toBe('oklch(31% 50% 0.25turn); OKLCH(62% 0.2 90)');
  expect(editCount).toBe(2);
  expect(messages.at(-1)?.source).toBe('OKLCH(62% 0.2 90)');
});

test('multi-edit refuses a stale secondary target and any missing cursor', async () => {
  source = 'oklch(62% .35 260 / 80%); oklch(20% .1 80)';
  const before = panelCount;
  selections = [cursor(2), cursor(source.indexOf(';') + 1)];
  invoke();
  expect(panelCount).toBe(before);
  selections = [cursor(2), cursor(source.indexOf('20%'))];
  invoke();
  source = source.replace('20%', '30%');
  await receive({ type: 'apply', color });
  expect(messages.at(-1)?.type).toBe('error');
  expect(editCount).toBe(0);
});

test('convert accepts mixed CSS selections and cursors, preserving whitespace and alpha', async () => {
  source = '  #00f8  ; rgb(255, 0, 0); hsl(120 100% 50%); #12345678';
  selections = [cursor(0, 9), cursor(3), cursor(source.indexOf('255')), cursor(source.indexOf('120')), cursor(source.length)];
  await convert();
  expect(source.startsWith('  oklch(')).toBe(true);
  expect(source).toContain(')  ;');
  expect(source.split(';').map(s => rgbToHex(oklchToSrgb(parseOklch(s)!)))).toEqual([
    '#0000ff88', '#ff0000', '#00ff00', '#12345678',
  ]);
  expect(editCount).toBe(1);
  expect(editOptions).toEqual({ undoStopBefore: true, undoStopAfter: true });
});

test('convert is atomic for invalid, partial and already-OKLCH input', async () => {
  for (const text of ['#abc; var(--color)', '#abc; #abcdex', '#abc; myrgb(0 0 0)']) {
    source = text;
    selections = [cursor(1), cursor(9)];
    await convert();
    expect(source).toBe(text);
  }
  source = '#abcdef';
  selections = [cursor(0, 4)];
  await convert();
  expect(source).toBe('#abcdef');
  source = 'OKLCH(62% .35 260 / 80%)';
  selections = [cursor(3)];
  await convert();
  expect(editCount).toBe(0);
});

test('a selected numeric channel still opens its surrounding OKLCH picker', async () => {
  selections = [cursor(source.indexOf('0.35'), 4)];
  const before = panelCount;
  invoke();
  expect(panelCount).toBe(before + 1);
  await receive({type: 'ready'});
  expect(messages.at(-1)?.source).toBe('oklch(62% 0.35 260 / 80%)');
});
