const assert = require('node:assert/strict');
const { setTimeout: delay } = require('node:timers/promises');
const vscode = require('vscode');

const { commands, extensions, window, workspace } = vscode;
const execute = (id, ...args) => commands.executeCommand(id, ...args);
const heapMiB = () => Math.round(process.memoryUsage().heapUsed / 1048576);

async function waitFor(predicate, reason) {
  for (let i = 0; i < 100; i++) {
    if (predicate()) return;
    await delay(50);
  }
  assert.fail(reason);
}

const pickerTab = () => window.tabGroups.all.flatMap(group => group.tabs)
  .find(tab => tab.input instanceof vscode.TabInputWebview && tab.label === 'OKLCH Color');

async function undoOnce(document, content) {
  // VS Code routes undo to the focused control, including non-editor inputs.
  await execute('workbench.action.focusActiveEditorGroup');
  assert.equal(window.activeTextEditor?.document, document, 'Undo must target the edited document');
  await execute('undo');
  await waitFor(() => document.getText() === content, 'One undo must restore the entire document');
}

async function checkProviders(document, first, count, metrics) {
  const detect = () => execute('vscode.executeDocumentColorProvider', document.uri);
  const scan = performance.now();
  const colors = await detect();
  metrics.documentColorsMs = performance.now() - scan;
  assert.equal(colors.length, count);
  const match = colors.find(item => item.range.start.line === 1);
  assert.ok(match);
  assert.equal(document.getText(match.range), first);
  assert.ok(Math.abs(match.color.alpha - 0.8) < 0.001);
  const presentations = await execute('vscode.executeColorPresentationProvider', match.color, {
    uri: document.uri, range: match.range,
  });
  assert.ok(presentations.some(item => item.textEdit?.newText === first));

  const hover = performance.now();
  const hovers = await execute('vscode.executeHoverProvider', document.uri, match.range.start.translate(0, 2));
  metrics.hoverMs = performance.now() - hover;
  const link = hovers.flatMap(item => item.contents)
    .map(item => item.value?.match(/command:visualiseOklch\.editColor\?([^)]*)/u)?.[1]).find(Boolean);
  assert.ok(link);
  const [target] = JSON.parse(decodeURIComponent(link));
  assert.equal(target.source, first);

  return { detect, match, target };
}

// Includes text edits, provider calls, and extension-host IPC. Never use wall time as a pass condition.
async function checkEdits(editor, content, count, { detect, target, match }, metrics) {
  const { document } = editor;
  const samples = [];
  for (let i = 0; i < 24; i++) {
    const changed = `oklch(${71 + i}% .09 43)`;
    const edit = performance.now();
    assert.ok(await editor.edit(builder => builder.replace(match.range, changed)));
    const nextColors = await detect();
    if (i >= 4) samples.push(performance.now() - edit);
    assert.equal(nextColors.length, count);
    const next = nextColors.find(item => item.range.start.line === 1);
    assert.equal(document.getText(next.range), changed);
    if (i === 0) {
      await execute('visualiseOklch.editColor', target);
      assert.equal(pickerTab(), undefined, 'Stale hover must not open the picker');
    }
    await undoOnce(document, content);
    const restored = (await detect()).find(item => item.range.start.line === 1);
    assert.ok(restored.range.isEqual(match.range));
  }
  samples.sort((a, b) => a - b);
  metrics.editAndDetectMedianMs = (samples[9] + samples[10]) / 2;
  metrics.editAndDetectP95Ms = samples[18];
}

async function checkSplitAndFallback(editor, content, metrics) {
  const { document } = editor;
  const split = await window.showTextDocument(document, vscode.ViewColumn.Beside);
  assert.notEqual(split.viewColumn, editor.viewColumn);
  const last = document.lineAt(document.lineCount - 2).range;
  const scroll = performance.now();
  const listener = window.onDidChangeTextEditorVisibleRanges(event => {
    if (event.textEditor === split && event.visibleRanges.some(range => range.contains(last.start))) {
      metrics.revealMs ??= performance.now() - scroll;
    }
  });
  try {
    split.revealRange(last);
    await waitFor(() => metrics.revealMs !== undefined, 'End of document not revealed');
  } finally {
    listener.dispose();
  }
  const config = workspace.getConfiguration('editor');
  await config.update('colorDecorators', false, vscode.ConfigurationTarget.Workspace);
  await execute('visualiseOklch.refresh');
  await waitFor(() => !workspace.getConfiguration('editor').get('colorDecorators'), 'Fallback mode did not start');
  split.selection = new vscode.Selection(last.start.translate(0, 5), last.start.translate(0, 5));
  await execute('visualiseOklch.editColor');
  await waitFor(pickerTab, 'The OKLCH picker should open beside the editor');
  // A newly opened webview can take focus after the next text editor opens.
  // Finish this scenario before sending a global undo in the conversion test.
  assert.ok(await window.tabGroups.close(pickerTab()));
  await waitFor(() => !pickerTab(), 'The picker should close without making an edit');
  assert.equal(document.getText(), content);
}

async function checkMultiSelection() {
  const content = '["#0000ff", "rgb(255 0 0)"]';
  const document = await workspace.openTextDocument({ language: 'json', content });
  const editor = await window.showTextDocument(document);
  editor.selections = JSON.parse(content).map(value => {
    const at = content.indexOf(value);
    return new vscode.Selection(0, at, 0, at + value.length);
  });
  await execute('visualiseOklch.convertToOklch');
  const result = JSON.parse(document.getText());
  assert.equal(result.length, 2);
  for (const color of result) assert.match(color, /^oklch\(/u);
  const colors = await execute('vscode.executeDocumentColorProvider', document.uri);
  colors.sort((a, b) => a.range.start.compareTo(b.range.start));
  assert.deepEqual(colors.map(({ color }) =>
    [color.red, color.green, color.blue].map(channel => Math.round(channel * 255))
  ), [[0, 0, 255], [255, 0, 0]]);
  await undoOnce(document, content);
}

async function run() {
  // Never edit settings in a user's workspace.
  const folder = workspace.workspaceFolders?.[0]?.uri.fsPath;
  assert.ok(folder && folder === process.env.OKLCH_TEST_FOLDER);
  const extension = extensions.getExtension('shreyam1008.visualise-oklch');
  assert.ok(extension);
  const metrics = { vscode: vscode.version, initialHeapMiB: heapMiB(), alreadyActive: extension.isActive };
  const start = performance.now();
  await extension.activate();
  metrics.activateMs = performance.now() - start;
  assert.ok(extension.isActive);

  // A JSON document keeps CSS language-service colors out of these results.
  const first = 'oklch(62% 0.35 260 / 80%)';
  const palette = Array.from({ length: 1000 }, (_, i) => `oklch(60% .35 ${i / 3})`);
  const content = JSON.stringify([first, ...palette, ' '.repeat(260000), first], null, 2);
  const document = await workspace.openTextDocument({ language: 'json', content });
  const editor = await window.showTextDocument(document);
  const count = palette.length + 2;
  const provider = await checkProviders(document, first, count, metrics);
  await checkEdits(editor, content, count, provider, metrics);
  await checkSplitAndFallback(editor, content, metrics);
  metrics.finalHeapMiB = heapMiB();
  // The v2 baseline has no conversion command.
  metrics.multiSelection = extension.packageJSON.contributes.commands.some(c => c.command === 'visualiseOklch.convertToOklch');
  if (metrics.multiSelection) await checkMultiSelection();
  console.log('OKLCH editor checks passed', JSON.stringify(metrics));
}

module.exports = { run };
