import { expect, test } from 'bun:test';
import type { ExtensionContext } from 'vscode';
import { isOklchInSrgbGamut, oklchToSrgb, parseOklch, srgbToOklch } from '../src/color';
import { saveLibrary } from '../src/library';
import { contrastRatio, inP3, scale, tokens } from '../src/tools';

test('classifies a wider gamut without clipping first', () => {
  const red = parseOklch('oklch(62% .27 29)')!;
  expect(isOklchInSrgbGamut(red)).toBe(false);
  expect(inP3(red)).toBe(true);
  expect(inP3({ ...red, chroma: .4 })).toBe(false);
  expect(inP3({ ...red, chroma: 0 })).toBe(true);
});

test('contrast composites foreground alpha before calculating luminance', () => {
  const black = { red: 0, green: 0, blue: 0, alpha: 1 };
  expect(contrastRatio(black, '#ffffff')).toBe(21);
  const white = { red: 1, green: 1, blue: 1, alpha: 1 };
  expect(contrastRatio(oklchToSrgb(srgbToOklch(white)), '#000000')).toBe(21);
  expect(contrastRatio({ ...black, alpha: 0 }, '#ff4588')).toBe(1);
  expect(contrastRatio({ ...black, alpha: .5 }, '#ffffff')).toBeCloseTo(3.97665, 4);
});

test('scale steps have even L, fit sRGB and export both CSS and Tailwind v4', () => {
  const ramp = scale(parseOklch('oklch(70% .35 264.05 / 75%)')!);
  expect(ramp).toHaveLength(11);
  for (const [index, {css}] of ramp.entries()) {
    const color = parseOklch(css)!;
    expect(color.lightness).toBeCloseTo(.98 - index * .08, 6);
    expect(color.alpha).toBe(.75);
    expect(isOklchInSrgbGamut(color)).toBe(true);
  }
  expect(tokens(ramp, false)).toContain(':root {\n  --color-brand-50:');
  expect(tokens(ramp, true)).toStartWith('@theme {');
  expect(tokens(ramp, true)).toContain('--color-brand-950:');
});

test('workspace history defaults off and rejects arbitrary strings', async () => {
  const entries: unknown[] = [];
  const context = {workspaceState:{update: (_key: string, data: unknown) => entries.push(data)}} as unknown as ExtensionContext;
  const favorites = ['oklch(50% 0 0)'];
  await saveLibrary(context, { favorites, recent: favorites, remember: false });
  await saveLibrary(context, { favorites, recent: ['bad'], remember: true });
  await saveLibrary(context, { favorites: Array.from({length: 13}, () => favorites[0]), recent: [], remember: true });
  expect(entries).toEqual([{favorites, recent: [], remember: false}]);
});
