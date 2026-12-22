/* eslint-disable unicorn/require-post-message-target-origin -- VS Code's webview messaging is not Window.postMessage. */
import { randomBytes } from 'node:crypto';
import * as vscode from 'vscode';
import { findOklchAtOffset, isPickerColor } from './picker';
import { convertToOklch, literalRange, replaceColors, selectedColors } from './commands';
import { saveLibrary } from './library';
import { getConfig } from './config';
import { pickerHtml } from './pickerHtml';

interface HoverColorTarget {
  uri: string;
  version: number;
  offset: number;
  source: string;
}

export const provideOklchHover = (
  document: vscode.TextDocument, position: vscode.Position, token: vscode.CancellationToken,
): vscode.Hover | undefined => {
  if (token.isCancellationRequested || !getConfig().enabled) { return; }
  const offset = document.offsetAt(position);
  const start = document.positionAt(Math.max(0, offset - 4096));
  const base = document.offsetAt(start);
  const match = findOklchAtOffset(document.getText(new vscode.Range(start, document.positionAt(offset + 4096))), offset - base);
  if (!match || token.isCancellationRequested) { return; }
  const target: HoverColorTarget = { uri: document.uri.toString(), version: document.version, offset: base + match.start, source: match.source };
  const args = encodeURIComponent(JSON.stringify([target])).replaceAll('(', '%28').replaceAll(')', '%29');
  const contents = new vscode.MarkdownString();
  contents.appendMarkdown(`**Visualise OKLCH**\n\n[Open OKLCH picker](command:visualiseOklch.editColor?${args})\n\nAdjust lightness, chroma, hue, and alpha independently.`);
  contents.isTrusted = { enabledCommands: ['visualiseOklch.editColor'] };
  return new vscode.Hover(contents, new vscode.Range(document.positionAt(base + match.start), document.positionAt(base + match.end)));
};

export const registerOklchEditor = (context: vscode.ExtensionContext): vscode.Disposable => {
  let panel: vscode.WebviewPanel | undefined;
  const convert = vscode.commands.registerCommand('visualiseOklch.convertToOklch', convertToOklch);
  const command = vscode.commands.registerCommand('visualiseOklch.editColor', (target?: HoverColorTarget) => {
    if (target !== undefined && (!target || typeof target.uri !== 'string' || !Number.isSafeInteger(target.version) || !Number.isSafeInteger(target.offset) || target.offset < 0 || typeof target.source !== 'string')) { return; }
    const editor = target ? vscode.window.visibleTextEditors.find(item => item.document.uri.toString() === target.uri) : vscode.window.activeTextEditor;
    if (!editor || !getConfig().enabled) { return; }
    const document = editor.document;
    if (target && (document.version !== target.version || document.getText(new vscode.Range(document.positionAt(target.offset), document.positionAt(target.offset + target.source.length))) !== target.source)) {
      void vscode.window.showInformationMessage('This color changed. Hover it again to open the OKLCH picker.');
      return;
    }
    const items = selectedColors(editor, false, target?.offset);
    const primary = items[0];
    if (!primary || (target && primary.source !== target.source)) {
      void vscode.window.showInformationMessage('Select one OKLCH color per cursor or place each cursor inside an OKLCH color.');
      return;
    }
    panel?.dispose();
    const currentPanel = vscode.window.createWebviewPanel('visualiseOklch.picker', 'OKLCH Color', vscode.ViewColumn.Beside, {
      enableScripts: true,
      localResourceRoots: [vscode.Uri.joinPath(context.extensionUri, 'dist')],
    });
    panel = currentPanel;
    let version = document.version;
    let busy = false;
    let closed = false;
    const id = randomBytes(16).toString('hex');
    const scriptUri = currentPanel.webview.asWebviewUri(vscode.Uri.joinPath(context.extensionUri, 'dist', 'picker.js'));
    currentPanel.webview.html = pickerHtml(context.asAbsolutePath('media/picker.html'), currentPanel.webview.cspSource, scriptUri.toString(), id);
    const listener = currentPanel.webview.onDidReceiveMessage(async (message: unknown) => {
      if (closed || !message || typeof message !== 'object') { return; }
      const data = message as { type?: string; color?: unknown };
      if (data.type === 'ready') {
        await currentPanel.webview.postMessage({
          type: 'init', id, source: primary.source, count: items.length, library: context.workspaceState?.get('library'),
        });
      } else if (data.type === 'library') {
        await saveLibrary(context, data);
      } else if (data.type === 'apply' && !busy && isPickerColor(data.color)) {
        if (document.isClosed || document.version !== version || items.some(item => document.getText(literalRange(document, item)) !== item.source)) {
          await currentPanel.webview.postMessage({ type: 'error', text: 'The document changed. Reopen the picker at this color before applying.' });
          return;
        }
        busy = true;
        try {
          const applied = await replaceColors(editor, items, data.color);
          if (!closed) {
            if (applied) {
              version = document.version;
              await currentPanel.webview.postMessage({ type: 'applied', source: primary.source });
            } else {
              await currentPanel.webview.postMessage({ type: 'error', text: 'The edit could not be applied. Check whether the file is read-only, then reopen the picker.' });
            }
          }
        } catch {
          if (!closed) {
            await currentPanel.webview.postMessage({ type: 'error', text: 'The edit failed. Reopen the picker and try again.' });
          }
        } finally { busy = false; }
      }
    });
    currentPanel.onDidDispose(() => {
      closed = true;
      listener.dispose();
      if (panel === currentPanel) { panel = undefined; }
    });
  });
  return new vscode.Disposable(() => { convert.dispose(); command.dispose(); panel?.dispose(); });
};
