import { test } from 'bun:test';

// The extension and picker fixtures mock different VS Code APIs. Bun retains
// module mocks across files, so run this host in its own process.
test('VS Code extension provider and decoration lifecycle', () => {
  const result = Bun.spawnSync([process.execPath, 'test', './extension.fixture.ts'], { cwd: import.meta.dir });
  if (result.exitCode !== 0) {
    throw new Error(result.stdout.toString() + result.stderr.toString());
  }
});
