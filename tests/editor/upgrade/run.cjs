const assert = require('node:assert/strict');
const { dirname } = require('node:path');
const vscode = require('vscode');
const host = require('../host.cjs');

const { workspace, ConfigurationTarget } = vscode;
const preferences = [
  ['enabled', true, ConfigurationTarget.Global],
  ['fullScanMaxChars', 100000, ConfigurationTarget.Global],
  ['updateDelayMs', 27, ConfigurationTarget.Global],
  ['linePadding', 13, ConfigurationTarget.Workspace],
  ['maxVisibleMatches', 123, ConfigurationTarget.Workspace],
];

exports.run = async () => {
  const folder = workspace.workspaceFolders?.[0]?.uri.fsPath;
  assert.ok(folder && folder === process.env.OKLCH_TEST_FOLDER);
  const extension = vscode.extensions.getExtension('shreyam1008.visualise-oklch');
  assert.ok(extension);
  assert.equal(dirname(extension.extensionPath), process.env.OKLCH_EXTENSIONS);
  assert.equal(extension.packageJSON.version, process.env.OKLCH_VERSION);

  for (const [key, value, scope] of preferences) {
    if (process.env.OKLCH_SEED === 'true') {
      await workspace.getConfiguration('visualiseOklch').update(key, value, scope);
    }
    const config = workspace.getConfiguration('visualiseOklch');
    const field = scope === ConfigurationTarget.Global ? 'globalValue' : 'workspaceValue';
    assert.equal(config.inspect(key)?.[field], value, `${key} at ${field}`);
    assert.equal(config.get(key), value, key);
  }

  await host.run();
  // Restore native swatches after the shared host suite checks fallback mode.
  await workspace.getConfiguration('editor').update('colorDecorators', undefined, ConfigurationTarget.Workspace);
  console.log(`VS Code ${vscode.version} passed with installed Visualise OKLCH ${extension.packageJSON.version}`);
};
