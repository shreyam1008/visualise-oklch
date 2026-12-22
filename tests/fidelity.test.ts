import { expect, test } from 'bun:test';
import { formatNormalizedOklch, isOklchInSrgbGamut, maxSrgbChroma, oklchToSrgb, parseOklch, rgbToHex } from '../src/color';
import { buildOklchEdit } from '../src/picker';
import { colorFormats, parseColorInput } from '../src/siteColor';

test('pure blue survives copying between the website and the editor', () => {
  const blue = parseColorInput('#0000ff')!;
  const copy = colorFormats(blue).oklch!;
  expect(colorFormats(parseColorInput(copy)!).hex).toBe('#0000ff');
  expect(rgbToHex(oklchToSrgb(parseOklch(copy)!))).toBe('#0000ff');
  expect(maxSrgbChroma(blue.lightness, blue.hueDegrees)).toBeCloseTo(blue.chroma, 5);
  // This ray exits and re-enters sRGB. A fit should never increase chroma.
  const gap = { ...blue, chroma: 0.29 };
  expect(isOklchInSrgbGamut(gap)).toBe(false);
  expect(maxSrgbChroma(gap.lightness, gap.hueDegrees, gap.chroma)).toBeLessThan(0.27);
});

function checkRoundTrip(hex: string) {
  const formats = colorFormats(parseColorInput(hex)!);
  for (const css of Object.values(formats)) {
    const result = rgbToHex(oklchToSrgb(parseColorInput(css)!));
    if (result !== hex) throw new Error(`${hex} → ${css} → ${result}`);
  }
}

test('every converter format retains the 140,608 sampled sRGB colors', () => {
  for (let r = 0; r <= 255; r += 5) {
    for (let g = 0; g <= 255; g += 5) {
      for (let b = 0; b <= 255; b += 5) {
        const hex = '#' + ((1 << 24) + r * 65536 + g * 256 + b).toString(16).slice(1);
        checkRoundTrip(hex);
      }
    }
  }
}, 20000);

test('editing keeps the authored layout and unchanged units and alpha', () => {
  const source = 'OKLCH(.75\n  30%  .5turn / .456789)';
  expect(buildOklchEdit(source, { ...parseOklch(source)!, chroma: .16 }))
    .toBe('OKLCH(.75\n  40%  .5turn / .456789)');
  expect(buildOklchEdit(source, { ...parseOklch(source)!, hueDegrees: 270 }))
    .toBe('OKLCH(.75\n  30%  0.75turn / .456789)');
});

test('Oklab blue retains precision and invalid huge chroma is rejected', () => {
  const css = colorFormats(parseColorInput('#0000ff')!).oklab!;
  expect(colorFormats(parseColorInput(css)!).hex).toBe('#0000ff');
  expect(parseColorInput('oklab(50% 1.5e308 1.5e308)')).toBeNull();
  for (const [lightness,hueDegrees] of [[.77,22],[.44,352]] as const) {
    const color = { lightness, hueDegrees, chroma: maxSrgbChroma(lightness,hueDegrees,.4), alpha: 1 };
    expect(isOklchInSrgbGamut(parseOklch(formatNormalizedOklch(color))!)).toBe(true);
  }
});
