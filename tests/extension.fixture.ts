import { expect, mock, test } from 'bun:test';
import type * as vscode from 'vscode';

class Position {
  constructor(readonly line: number, readonly character: number) {}
}
class Range {
  constructor(readonly start: Position, readonly end: Position) {}
}
class Disposable {
  dispose(): void {}
}
const noop = () => new Disposable();
const document = {
  version: 1, lineCount: 1, languageId: 'css', text: '',
  getText: () => document.text,
  lineAt: () => ({ range: new Range(new Position(0, 0), new Position(0, document.text.length)) }),
  positionAt: (offset: number) => new Position(0, offset),
  offsetAt: (position: Position) => position.character,
};
const applied = new Map<Disposable, number>();
const editor = {
  document, visibleRanges: [],
  setDecorations(type: Disposable, options: unknown[]) {
    if (options.length > 0) { applied.set(type, options.length); } else { applied.delete(type); }
  },
};
let refresh: () => void;
let native = false;
let configurationChanged: (event: { affectsConfiguration: () => boolean }) => void;
let provider: vscode.DocumentColorProvider;
const listeners = new Set<(event: vscode.TextDocumentChangeEvent) => void>();
mock.module('vscode', () => ({
  Position, Range, Disposable,
  Color: class { constructor(readonly red: number, readonly green: number, readonly blue: number, readonly alpha: number) {} },
  ColorInformation: class { constructor(readonly range: Range, readonly color: vscode.Color) {} },
  DecorationRangeBehavior: { ClosedClosed: 1 },
  MarkdownString: class { appendMarkdown() {} appendCodeblock() {} },
  workspace: {
    getConfiguration: () => ({ get: (key: string, fallback: unknown) => key === 'colorDecorators' ? native : fallback }),
    onDidChangeConfiguration: (fn: typeof configurationChanged) => {
      configurationChanged = fn;
      return noop();
    },
    onDidChangeTextDocument: (handler: (event: vscode.TextDocumentChangeEvent) => void) => {
      listeners.add(handler);
      return { dispose: () => listeners.delete(handler) };
    }, onDidCloseTextDocument: noop,
  },
  window: {
    visibleTextEditors: [editor],
    onDidChangeActiveTextEditor: noop, onDidChangeVisibleTextEditors: noop, onDidChangeTextEditorVisibleRanges: noop,
    createTextEditorDecorationType: noop,
  },
  commands: { registerCommand: (id: string, fn: () => void) => {
    if (id === 'visualiseOklch.refresh') { refresh = fn; }
    return noop();
  } },
  languages: { registerColorProvider: (_ids: string[], registration: vscode.DocumentColorProvider) => {
    provider = registration;
    return noop();
  }, registerHoverProvider: noop },
}));
const { activate, deactivate } = await import('../src/extension');

async function render(text: string) {
  document.text = text;
  document.version += 1;
  refresh();
  // The controller coalesces renders with a zero-delay timer on manual refresh.
  await Bun.sleep(5);
  return [...applied.values()].reduce((sum, count) => sum + count, 0);
}

test('native mode releases fallback listeners, swatches and queued renders', async () => {
  native = true;
  const subscriptions: vscode.Disposable[] = [];
  const initial = listeners.size;
  activate({ subscriptions } as unknown as vscode.ExtensionContext);
  const reconfigure = () => configurationChanged({ affectsConfiguration: () => true });
  try {
    expect(listeners.size).toBe(initial + 1);
    expect(await render('oklch(50% .2 20)')).toBe(0);
    native = false;
    reconfigure();
    expect(listeners.size).toBe(initial + 2);
    expect(await render('oklch(50% .2 20)')).toBe(1);
    refresh();
    native = true;
    reconfigure();
    await Bun.sleep(5);
    expect(applied.size).toBe(0);
    expect(listeners.size).toBe(initial + 1);
    native = false;
    reconfigure();
    expect(await render('oklch(50% .2 20)')).toBe(1);
  } finally {
    deactivate();
    for (const subscription of subscriptions) subscription.dispose();
    native = false;
  }
  expect(listeners.size).toBe(initial);
});

test('the preview limit counts rendered colors, including after unsupported CSS expressions', async () => {
  activate({ subscriptions: [] } as unknown as vscode.ExtensionContext);
  try {
    const invalid = 'oklch(var(--l) .1 20);'.repeat(500);
    const valid = 'oklch(50% 0 0);';
    expect(await render(invalid + valid)).toBe(1);
    expect(await render(invalid + valid.repeat(501))).toBe(500);
  } finally { deactivate(); }
});

test('revisiting a cached color recreates its pruned decoration type', async () => {
  activate({ subscriptions: [] } as unknown as vscode.ExtensionContext);
  try {
    const colors = Array.from({ length: 800 }, (_, i) =>
      `oklch(${30 + 10 * Math.floor(i / 160)}% .085 ${i % 160 * 2})`);
    expect(await render(colors.slice(0, 400).join(';'))).toBe(400);
    const [firstType] = applied.keys();
    expect(await render(colors.slice(400).join(';'))).toBe(400);
    expect(await render(colors[0]!)).toBe(1);
    expect([...applied.keys()][0]).not.toBe(firstType);
  } finally { deactivate(); }
});

function nativeHost(lines: string[]) {
  const subscriptions: vscode.Disposable[] = [];
  activate({ subscriptions } as unknown as vscode.ExtensionContext);
  const reads: number[] = [];
  const offsets: number[] = [];
  const indexLines = () => {
    let offset = 0;
    for (const [i, line] of lines.entries()) {
      offsets[i] = offset;
      offset += line.length + 1;
    }
  };
  indexLines();
  const doc = {
    version: 1,
    languageId: 'json',
    get lineCount() { return lines.length; },
    offsetAt: (position: Position) => offsets[position.line]! + position.character,
    positionAt: (offset: number) => {
      const line = offsets.findLastIndex(n => n <= offset);
      return new Position(line, offset - offsets[line]!);
    },
    lineAt: (line: number) => ({
      range: new Range(new Position(line, 0), new Position(line, lines[line]!.length)),
    }),
    getText: (range?: Range) => {
      const text = range
        ? lines.slice(range.start.line, range.end.line + 1).join('\n')
        : lines.join('\n');
      reads.push(text.length);
      return text;
    },
  };
  return {
    reads,
    async colors(token?: { isCancellationRequested: boolean }) {
      return (await provider.provideDocumentColors(
        doc as unknown as vscode.TextDocument, (token ?? { isCancellationRequested: false }) as vscode.CancellationToken,
      ))!;
    },
    edit(line: number, text: string, notify = true) {
      const range = doc.lineAt(line).range;
      lines.splice(line, 1, ...text.split('\n'));
      doc.version += 1;
      indexLines();
      if (notify) {
        const event = { document: doc, contentChanges: [{ range, text }] };
        for (const listener of listeners) listener(event as unknown as vscode.TextDocumentChangeEvent);
      }
    },
    dispose() { for (const subscription of subscriptions) subscription.dispose(); },
  };
}

test('native provider reuses untouched lines and the entire same-version result', async () => {
  const host = nativeHost(Array.from({ length: 2000 }, (_, i) => ' '.repeat(128) + `oklch(60% .1 ${i})`));
  try {
    const before = await host.colors();
    expect(before.length).toBe(2000);
    expect(await host.colors()).toBe(before);
    host.edit(700, 'removed');
    host.edit(701, 'oklch(10% 0 0) oklch(50% 0 0)');
    const after = await host.colors();
    expect(after.length).toBe(2000);
    expect(after[699]).toBe(before[699]);
    expect(after[700]!.range.start.line).toBe(701);
    expect(after[701]!.range.start.character).toBe(15);
    expect(after[702]).toBe(before[702]);
    expect(host.reads.length).toBe(2);
    expect(host.reads[1]).toBeLessThan(64);
  } finally { host.dispose(); }
});

test('multiline, structural and unobserved changes preserve complete native results', async () => {
  const host = nativeHost(['unrelated', '50% 0 0)', 'oklch(80% 0 0)']);
  try {
    expect((await host.colors()).length).toBe(1);
    host.edit(0, 'oklch(');
    expect((await host.colors())[0]!.range.end.line).toBe(1);
    host.edit(1, '50% 0 0');
    expect((await host.colors()).length).toBe(1);
    host.edit(1, '50% 0 0)');
    expect((await host.colors()).length).toBe(2);
    host.edit(0, 'oklch(10% 0 0)');
    expect((await host.colors())[0]!.range.end.line).toBe(0);
    host.edit(1, 'new\nline');
    expect((await host.colors())[1]!.range.start.line).toBe(3);
    host.edit(0, 'removed', false);
    expect((await host.colors()).length).toBe(1);
  } finally { host.dispose(); }
});

test('cancelled or stale scans cannot publish or cache partial native results', async () => {
  const host = nativeHost(['oklch(30% .1 60);'.repeat(4000)]);
  try {
    const token = { isCancellationRequested: false };
    const cancelled = host.colors(token);
    token.isCancellationRequested = true;
    expect(await cancelled).toEqual([]);
    const stale = host.colors();
    host.edit(0, 'oklch(0% 0 0)');
    expect(await stale).toEqual([]);
    expect((await host.colors()).length).toBe(1);
  } finally { host.dispose(); }
});
