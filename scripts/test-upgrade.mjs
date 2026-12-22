import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { downloadAndUnzipVSCode, resolveCliPathFromVSCodeExecutablePath, runTests } from '@vscode/test-electron';

const [previous, current, ...versions] = process.argv.slice(2);
assert.ok(previous && current, 'Usage: node scripts/test-upgrade.mjs previous.vsix current.vsix [editor versions...]');
const root = fileURLToPath(new URL('../', import.meta.url));
const output = join(root, '.artifacts', 'v3', new Date().toISOString().slice(0, 10));
const cachePath = resolve(process.env.OKLCH_EDITOR_CACHE || join(output, 'editor-cache'));
const displayEnv = process.platform === 'linux' && process.env.DISPLAY
  ? { WAYLAND_DISPLAY: undefined, XDG_SESSION_TYPE: 'x11' } : {};
const harness = join(root, 'tests', 'editor', 'upgrade');
const packages = [previous, current].map(file => {
  const path = resolve(file);
  const manifest = JSON.parse(execFileSync('unzip', ['-p', path, 'extension/package.json'], { encoding: 'utf8' }));
  assert.equal(`${manifest.publisher}.${manifest.name}`, 'shreyam1008.visualise-oklch');
  assert.match(manifest.version, /^\d+\.\d+\.\d+$/u);
  return { path, version: manifest.version };
});
assert.ok(packages[0].version.localeCompare(packages[1].version, 'en', { numeric: true }) < 0,
  'Expected the previous VSIX first and a newer VSIX second');

await mkdir(cachePath, { recursive: true });
await mkdir(output, { recursive: true });
for (const version of versions.length > 0 ? versions : ['stable']) {
  const vscodeExecutablePath = await downloadAndUnzipVSCode({ version, cachePath });
  const cli = resolveCliPathFromVSCodeExecutablePath(vscodeExecutablePath);
  const profile = await mkdtemp(join(output, 'upgrade-'));
  const folder = join(profile, 'workspace');
  const data = join(profile, 'user');
  const extensions = join(profile, 'extensions');
  const flags = [`--user-data-dir=${data}`, `--extensions-dir=${extensions}`, '--disable-telemetry'];
  // Never forward installation requests to an editor that launched this script.
  const env = {
    HOME: profile, VSCODE_IPC_HOOK_CLI: undefined, VSCODE_PORTABLE: undefined,
    // Under xvfb-run, Electron must use the virtual display even in a Wayland session.
    ...displayEnv,
  };
  try {
    await mkdir(folder);
    await mkdir(join(data, 'User'), { recursive: true });
    await writeFile(join(data, 'User', 'settings.json'), JSON.stringify({
      'chat.disableAIFeatures': true, 'extensions.autoUpdate': false, 'extensions.autoCheckUpdates': false,
      'files.hotExit': 'off', 'window.restoreWindows': 'none', 'workbench.startupEditor': 'none',
      'editor.wordWrap': 'off',
    }));
    // Keep the profile and workspace across both launches. Only the test harness
    // runs in development mode, so the real extension must load from the VSIX.
    for (const pkg of packages) {
      execFileSync(cli, [...flags, '--install-extension', pkg.path], { env: { ...process.env, ...env }, stdio: 'inherit' });
      await runTests({
        vscodeExecutablePath,
        extensionDevelopmentPath: harness,
        extensionTestsPath: join(harness, 'run.cjs'),
        extensionTestsEnv: {
          ...env, OKLCH_TEST_FOLDER: folder, OKLCH_EXTENSIONS: extensions,
          OKLCH_VERSION: pkg.version, OKLCH_SEED: String(pkg === packages[0]),
        },
        launchArgs: [folder, ...flags, '--disable-gpu'],
      });
    }
  } finally {
    await rm(profile, { recursive: true, force: true, maxRetries: 3 });
  }
}
