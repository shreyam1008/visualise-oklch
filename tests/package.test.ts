import { describe, expect, test } from 'bun:test';

interface PackageJsonShape {
  name?: string;
  publisher?: string;
  engines?: { vscode?: string };
  author?: {
    name?: string;
    url?: string;
  };
  contributes?: {
    commands?: { command: string }[];
    configuration?: {
      properties?: Record<string, unknown>;
    };
  };
  homepage?: string;
  keywords?: string[];
  packageManager?: string;
  scripts?: Record<string, string>;
  version?: string;
  description?: string;
}

const packageJson = await Bun.file(`${import.meta.dir}/../package.json`).json() as PackageJsonShape;

describe('package metadata', () => {
  test('upgrades existing installs and keeps the original commands on VS Code 1.96', () => {
    expect(`${packageJson.publisher}.${packageJson.name}`).toBe('shreyam1008.visualise-oklch');
    expect(packageJson.engines?.vscode).toBe('^1.96.0');
    const commands = packageJson.contributes?.commands?.map(item => item.command);
    expect(commands).toContain('visualiseOklch.refresh');
    expect(commands).toContain('visualiseOklch.editColor');
    expect(commands).toContain('visualiseOklch.convertToOklch');
  });

  test('uses a Bun-first toolchain and fast native type checking', () => {
    expect(packageJson.packageManager?.startsWith('bun@')).toBe(true);
    expect(packageJson.scripts?.build).toContain('bun build');
    expect(packageJson.scripts?.typecheck).toContain('tsgo');
    expect(packageJson.scripts?.typecheck).not.toContain('npm');
    expect(packageJson.scripts?.lint).toContain('oxlint');
  });

  test('keeps both publish targets wired', () => {
    expect(packageJson.scripts?.['publish:marketplace']).toContain('vsce');
    expect(packageJson.scripts?.['publish:openvsx']).toContain('ovsx');
  });

  test('exposes maintainer-facing listing metadata', () => {
    expect(packageJson.author?.name).toBe('Shreyam Adhikari');
    expect(packageJson.author?.url).toBe('https://shreyam1008.com.np');
    expect(packageJson.description).toContain('native color picker');
    expect(packageJson.homepage).toBe('https://visualise-oklch.shreyam1008.com.np/');
    expect(packageJson.keywords).toContain('picker');
    expect(packageJson.version).toMatch(/^\d+\.\d+\.\d+$/);
  });

  test('exposes performance tuning settings', () => {
    const properties = packageJson.contributes?.configuration?.properties ?? {};

    expect(properties['visualiseOklch.enabled']).toBeDefined();
    expect(properties['visualiseOklch.fullScanMaxChars']).toBeDefined();
    expect(properties['visualiseOklch.linePadding']).toBeDefined();
    expect(properties['visualiseOklch.maxVisibleMatches']).toBeDefined();
    expect(properties['visualiseOklch.updateDelayMs']).toBeDefined();
  });
});
