import { formatNormalizedOklch, isInLinearSrgbGamut, maxSrgbChroma, oklchToLinearSrgb, relativeLuminanceFor, type ParsedOklch, type RgbColor } from './color';

// Linear sRGB → XYZ D65 → linear Display P3. No sRGB clipping before conversion.
export const inP3 = (color: ParsedOklch): boolean => containsP3(oklchToLinearSrgb(color));
export const containsP3 = ({ red, green, blue }: RgbColor): boolean => {
  return isInLinearSrgbGamut({
    red: .8224619687 * red + .1775380313 * green,
    green: .0331941989 * red + .9668058011 * green,
    blue: .0170826307 * red + .0723974407 * green + .9105199286 * blue,
    alpha: 1,
  });
};

// WCAG 2.2 text contrast. Composite encoded sRGB over an opaque background
// before linearizing. Never round the ratio before testing a threshold.
export const contrastRatio = (color: RgbColor, background: string): number => {
  const component = (i: number) => parseInt(background.slice(i, i + 2), 16) / 255;
  const bg = { red: component(1), green: component(3), blue: component(5), alpha: 1 };
  const mix = (fg: number, base: number) => base + (fg - base) * color.alpha;
  const a = relativeLuminanceFor({
    red: mix(color.red, bg.red), green: mix(color.green, bg.green), blue: mix(color.blue, bg.blue), alpha: 1,
  });
  const b = relativeLuminanceFor(bg);
  return (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
};

export const scale = (color: ParsedOklch) => [50,100,200,300,400,500,600,700,800,900,950].map((step, i) => {
  const lightness = (98 - i * 8) / 100;
  const chroma = maxSrgbChroma(lightness, color.hueDegrees, color.chroma);
  const css = formatNormalizedOklch({ ...color, lightness, chroma });
  return { step, css };
});

export const tokens = (colors: ReturnType<typeof scale>, tailwind: boolean) =>
  `${tailwind ? '@theme' : ':root'} {\n${colors.map(({ step, css }) => `  --color-brand-${step}: ${css};`).join('\n')}\n}`;
