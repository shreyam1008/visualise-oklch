import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runTests } from '@vscode/test-electron';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = join(root, '.artifacts', 'v3', new Date().toISOString().slice(0, 10));
const versions = process.argv.slice(2);
await mkdir(output, { recursive: true });

for (const version of versions.length > 0 ? versions : ['stable']) {
  const profile = await mkdtemp(join(output, 'editor-'));
  const folder = join(profile, 'workspace');
  const userData = join(profile, 'user');
  try {
    await mkdir(folder);
    await mkdir(join(userData, 'User'), { recursive: true });
    await writeFile(join(userData, 'User', 'settings.json'), JSON.stringify({
      'chat.disableAIFeatures': true,
      'editor.wordWrap': 'off',
    }));
    await runTests({
      version,
      cachePath: process.env.OKLCH_EDITOR_CACHE || join(output, 'editor-cache'),
      extensionDevelopmentPath: root,
      extensionTestsPath: join(root, 'tests', 'editor', 'host.cjs'),
      extensionTestsEnv: {
        OKLCH_TEST_FOLDER: folder,
        ...(process.platform === 'linux' && process.env.DISPLAY
          ? { WAYLAND_DISPLAY: undefined, XDG_SESSION_TYPE: 'x11' } : {}),
      },
      launchArgs: [
        folder, '--disable-extensions', '--disable-telemetry', '--disable-gpu',
        `--user-data-dir=${userData}`,
        `--extensions-dir=${join(profile, 'extensions')}`,
      ],
    });
  } finally {
    await rm(profile, { recursive: true, force: true, maxRetries: 3 });
  }
}
