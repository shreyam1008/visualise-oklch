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
mock.module('vscode', () => ({
  Position, Range, Disposable,
  DecorationRangeBehavior: { ClosedClosed: 1 },
  MarkdownString: class { appendMarkdown() {} appendCodeblock() {} },
  workspace: {
    getConfiguration: () => ({ get: (key: string, fallback: unknown) => key === 'colorDecorators' ? false : fallback }),
    onDidChangeConfiguration: noop, onDidChangeTextDocument: noop, onDidCloseTextDocument: noop,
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
  languages: { registerColorProvider: noop, registerHoverProvider: noop },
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
