import { expect, test } from 'bun:test';
import { brandScale, contrast, convertBatch, paletteCSS, passingText, steps } from '../docs/guide-tools.js';
import { parseColorInput } from '../docs/color-tools.js';

test('batch export preserves custom property spelling, order, block and alpha', () => {
  const { rows, output } = convertBatch(`:root {
    --Orchid: oklch(73% 0.21 320);
    --leaf: oklch(70% 0.35 145); --glass: oklch(62% 0.23 260 / 40%);
  }`);
  expect(rows.map(row => row.mapped)).toEqual([false, true, true]);
  expect(output).toBe(':root {\n  --Orchid: #e074f8;\n  --leaf: #00bf34;\n  --glass: #317fff66;\n}');
  expect(convertBatch('oklch(0 0 0 / 50%)\noklch(1 0 0)').output).toBe('#00000080\n#ffffff');
});

test('bad or oversized batches fail together', () => {
  const color = 'oklch(70% 0.35 145)';
  expect(convertBatch((color + ';').repeat(100)).rows).toHaveLength(100);
  expect(() => convertBatch((color + ';').repeat(101))).toThrow('100');
  expect(() => convertBatch(' '.repeat(32001))).toThrow('32,000');
  expect(() => convertBatch(color + '; var(--accent)')).toThrow('entry 2');
  for (const input of ['', ':root {' + color + '}', color + ';--accent:' + color, 'oklch(0 0 0);color:red']) {
    expect(() => convertBatch(input)).toThrow();
  }
});

test('the exported ramp descends, keeps the original 500 and fits other shades into sRGB', () => {
  for (const seed of ['#7650da', '#999', '#00f', '#ff0', '#12905D', 'oklch(70% 0.35 145)']) {
    const shades = brandScale(seed);
    expect(shades.map(shade => shade.step)).toEqual(steps);
    expect(shades[5].css).toBe(seed);
    let previous = 1;
    for (const shade of shades) {
      const color = parseColorInput(shade.css);
      expect(color.lightness).toBeLessThan(previous);
      previous = color.lightness;
      if (shade.step !== 500) expect(shade.mapped).toBe(false);
    }
    const theme = paletteCSS(shades, 'lake-blue');
    expect(theme).toContain('@theme {\n  --color-lake-blue-50:');
    expect(theme).toContain('--color-lake-blue-500: ' + seed + ';');
  }
  expect(brandScale('oklch(70% 0.35 145)')[5].preview).toBe('#00bf34');
});

test('invalid seeds and unsafe token names cannot generate a theme', () => {
  for (const color of ['#000', '#fff', '#1234', 'oklch(.5 0 0 / .3)', 'red', '#123; color: blue']) {
    expect(() => brandScale(color)).toThrow();
  }
  for (const name of ['bad name', '5', '};', 'a'.repeat(33)]) {
    expect(() => paletteCSS([], name)).toThrow();
  }
});

test('contrast suggestions use the nearest passing text shade without rounding up', () => {
  const bg = { step: 900, luminance: 0 };
  const ink = { step: 400, luminance: 0.17495 };
  const nearer = { step: 300, luminance: 0.19 };
  const white = { step: 50, luminance: 1 };
  const shades = [white, nearer, ink, bg];
  expect(contrast(bg, white)).toBe(21);
  expect(contrast(bg, ink)).toBeCloseTo(4.499, 5);
  expect(passingText(shades, bg, ink)).toBe(nearer);
  expect(passingText(shades, bg, nearer)).toBeUndefined();
  expect(passingText([ink, bg], bg, ink)).toBeUndefined();
});
