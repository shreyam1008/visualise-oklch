import * as vscode from 'vscode';
import { formatNormalizedOklch, parseOklch, type ParsedOklch } from './color';
import { getConfig } from './config';
import { buildOklchEdit, isPickerColor } from './picker';
import { parseColorInput } from './siteColor';

interface Literal {
  offset: number;
  source: string;
  parsed: ParsedOklch;
}

export function literalRange(document: vscode.TextDocument, item: Literal): vscode.Range {
  return new vscode.Range(document.positionAt(item.offset), document.positionAt(item.offset + item.source.length));
}

// A conversion must name a complete token. Include surrounding context so
// selecting #abc within #abcdef cannot silently corrupt the original value.
export function selectedColors(editor: vscode.TextEditor, convert: boolean, hover?: number): Literal[] {
  const { document } = editor;
  const found = new Map<number, Literal>();
  const selections = hover === undefined ? editor.selections : [new vscode.Range(document.positionAt(hover), document.positionAt(hover))];
  for (const selection of selections) {
    const start = document.offsetAt(selection.start);
    const end = document.offsetAt(selection.end);
    const padding = convert && end > start ? 1 : 4096;
    const from = document.positionAt(Math.max(0, start - padding));
    const base = document.offsetAt(from);
    const text = document.getText(new vscode.Range(from, document.positionAt(end + padding)));
    const selected = text.slice(start - base, end - base);
    const cursor = start + (selected.length - selected.trimStart().length);
    let matched = false;
    for (const match of text.matchAll(/(?<![\w-])(?:#[\da-f]{3,8}(?![\w-])|(?:rgba?|hsla?|hwb|oklab|oklch)\([^()]*\))/gi)) {
      const offset = base + match.index;
      const source = match[0];
      if (offset > cursor) break;
      if (offset + source.length < cursor) continue;
      const inside = !convert && start >= offset && end <= offset + source.length;
      if (end !== start && !inside && (cursor !== offset || selected.trim() !== source)) continue;
      if (hover !== undefined && offset !== hover) continue;
      const parsed = convert ? parseColorInput(source) : parseOklch(source);
      if (!parsed || !isPickerColor(parsed)) continue;
      found.set(offset, { offset, source, parsed });
      matched = true;
      break;
    }
    if (!matched) return [];
  }
  return [...found.values()];
}

// Preserve primary-cursor order for the preview. Submit all replacements in
// one transaction and account for every earlier length change on the next Apply.
export async function replaceColors(editor: vscode.TextEditor, items: Literal[], next?: ParsedOklch): Promise<boolean> {
  const primary = items[0]!.parsed;
  const changes = items.map(item => {
    const color = { ...item.parsed };
    if (next) {
      for (const key of ['lightness', 'chroma', 'hueDegrees', 'alpha'] as const) {
        if (primary[key] !== next[key]) color[key] = next[key];
      }
    }
    const text = next ? buildOklchEdit(item.source, color)
      : /^oklch/i.test(item.source) ? item.source : formatNormalizedOklch(color);
    return { item, text, color };
  }).toSorted((a, b) => a.item.offset - b.item.offset);

  if (changes.every(({ item, text }) => text === item.source)) return true;
  const applied = await editor.edit(builder => {
    for (let index = changes.length - 1; index >= 0; index--) {
      const { item, text } = changes[index]!;
      if (item.source !== text) builder.replace(literalRange(editor.document, item), text);
    }
  }, { undoStopBefore: true, undoStopAfter: true });

  if (applied && next) {
    let shift = 0;
    for (const { item, text, color } of changes) {
      item.offset += shift;
      shift += text.length - item.source.length;
      item.source = text;
      item.parsed = color;
    }
  }
  return applied;
}

export async function convertToOklch(): Promise<void> {
  const editor = vscode.window.activeTextEditor;
  if (!editor || !getConfig().enabled) return;
  const colors = selectedColors(editor, true);
  if (colors.length === 0) {
    void vscode.window.showInformationMessage('Select one numeric CSS color per cursor or place each cursor inside a color.');
    return;
  }
  try {
    if (await replaceColors(editor, colors)) return;
  } catch {
    // The editor closed or rejected the transaction.
  }
  void vscode.window.showInformationMessage('Could not convert colors. Check that the document is editable.');
}
