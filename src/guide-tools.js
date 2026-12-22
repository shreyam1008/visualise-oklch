import {
  parseColorInput, colorFormats, isOklchInSrgbGamut, maxSrgbChroma,
  oklchToSrgb,
} from './siteColor';
import { relativeLuminanceFor } from './color';

// Accept a small, explicit subset of CSS. A partial export could drop a token.
export function convertBatch(source) {
  if (source.length > 32000) throw new Error('Paste at most 32,000 characters.');
  const block = /^\s*:root\s*\{([^{}]*)\}\s*$/i.exec(source);
  const entries = (block?.[1] ?? source).split(/[;\n]/).map(s => s.trim()).filter(Boolean);
  if (entries.length === 0 || entries.length > 100) throw new Error('Enter 1 to 100 OKLCH values.');
  const rows = entries.map((line, index) => {
    const match = /^(?:(--[\w-]+)\s*:\s*)?(oklch\([^()]*\))$/i.exec(line);
    const value = match && parseColorInput(match[2]);
    if (!value || (block && !match[1])) {
      throw new Error('Check entry ' + (index + 1) + '. Use oklch(70% 0.15 220) or --sky: oklch(70% 0.15 220).');
    }
    return {
      name: match[1], original: match[2], mapped: !isOklchInSrgbGamut(value),
      hex: colorFormats(value).hex,
    };
  });
  if (rows.some(row => Boolean(row.name) !== Boolean(rows[0].name))) {
    throw new Error('Use either named CSS variables or plain colors throughout.');
  }
  const lines = rows.map(({ name, hex }) => name ? name + ': ' + hex + ';' : hex);
  const output = block ? ':root {\n  ' + lines.join('\n  ') + '\n}' : lines.join('\n');
  return { rows, output };
}

export const steps = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];

export function brandScale(input) {
  const seed = input.trim();
  const base = /^(?:#|oklch\()/i.test(seed) && parseColorInput(seed);
  if (!base || base.alpha !== 1) throw new Error('Use an opaque HEX or OKLCH color for the palette.');
  if (base.lightness === 0 || base.lightness === 1) {
    throw new Error('Pick a color between black and white to leave room for lighter and darker shades.');
  }

  // Leave the original 500 literal untouched, even outside sRGB. Interpolate
  // the two halves independently so no generated step crosses the seed.
  return steps.map((step, index) => {
    const distance = Math.abs(index - 5) / 5;
    const end = index < 5 ? 1 : 0;
    const target = base.lightness + (end - base.lightness) * distance * (index < 5 ? 0.94 : 0.72);
    // Fit to the serialized coordinates. Rounding a boundary color afterwards
    // can move the exported shade back out of gamut.
    const lightness = Number(target.toFixed(6));
    const hueDegrees = Number(base.hueDegrees.toFixed(2));
    const limit = maxSrgbChroma(lightness, hueDegrees, base.chroma);
    const chroma = Math.floor(limit * 10000) / 10000;
    const candidate = { lightness, hueDegrees, chroma, alpha: 1 };
    // A narrow interval near blue can have a lower chroma bound as well.
    if (!isOklchInSrgbGamut(candidate)) candidate.chroma = limit;
    const css = step === 500 ? seed : colorFormats(candidate).oklch;
    const color = parseColorInput(css);
    const mapped = !isOklchInSrgbGamut(color);
    const preview = mapped ? colorFormats(color).hex : css;
    return {
      step, css, mapped, preview,
      luminance: relativeLuminanceFor(oklchToSrgb(parseColorInput(preview))),
    };
  });
}

export function paletteCSS(shades, name) {
  if (!/^[a-z][a-z0-9-]{0,31}$/.test(name)) {
    throw new Error('Start the name with a lowercase letter. Use up to 32 lowercase letters, numbers or hyphens.');
  }
  const lines = shades.map(({ step, css }) => '  --color-' + name + '-' + step + ': ' + css + ';');
  return '@theme {\n' + lines.join('\n') + '\n}';
}

export function contrast(a, b) {
  return (Math.max(a.luminance, b.luminance) + 0.05) / (Math.min(a.luminance, b.luminance) + 0.05);
}

export function passingText(shades, background, text) {
  if (contrast(background, text) >= 4.5) return;
  const distance = shade => Math.abs(shade.step - text.step);
  return shades.filter(shade => contrast(background, shade) >= 4.5)
    .toSorted((a, b) => distance(a) - distance(b))[0];
}
