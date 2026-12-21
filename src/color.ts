export interface ParsedOklch {
  alpha: number;
  chroma: number;
  hueDegrees: number;
  lightness: number;
}

export interface RgbColor {
  alpha: number;
  blue: number;
  green: number;
  red: number;
}

export interface HslColor {
  alpha: number;
  hueDegrees: number;
  lightness: number;
  saturation: number;
}

interface LinearRgbColor extends RgbColor {}

export interface ResolvedSwatch {
  darkBorderColor: string;
  hex: string;
  lightBorderColor: string;
  normalized: string;
  rgb: RgbColor;
}

// Match only literal CSS channels. Nested functions are located by the scanner
// but cannot be evaluated without a CSS context. Capture each unit separately.
const number = String.raw`[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?`;
const channelPattern = `(?:none|(${number})(%)?)`;
const anglePattern = `(?:none|(${number})(deg|grad|rad|turn)?)`;
const literal = new RegExp(String.raw`^\s*oklch\s*\(\s*${channelPattern}\s+${channelPattern}\s+${anglePattern}(?:\s*\/\s*(${channelPattern}))?\s*\)\s*$`, 'i');

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

const wrapDegrees = (value: number): number => {
  const wrapped = value % 360;
  return wrapped < 0 ? wrapped + 360 : wrapped;
};

const formatNumber = (value: number, digits = 4): string => {
  const fixed = value.toFixed(digits);
  return fixed.replace(/(?:\.0+|(\.\d*?[1-9])0+)$/, '$1');
};

export const parseOklch = (input: string): ParsedOklch | null => {
  const parts = literal.exec(input);
  if (!parts) return null;
  const lightness = Number(parts[1] ?? 0) / (parts[2] ? 100 : 1);
  const chroma = Number(parts[3] ?? 0) / (parts[4] ? 250 : 1);
  const hue = Number(parts[5] ?? 0);
  const alpha = parts[7] === undefined ? 1 : Number(parts[8] ?? 0) / (parts[9] ? 100 : 1);
  if (!Number.isFinite(lightness) || !Number.isFinite(chroma) || !Number.isFinite(hue) || !Number.isFinite(alpha)) return null;
  const unit = parts[6]?.toLowerCase();
  const degrees = unit === 'turn' ? (hue % 1) * 360 : unit === 'grad' ? (hue % 400) * .9
    : unit === 'rad' ? (hue % (2 * Math.PI)) * (180 / Math.PI) : hue;
  return {
    alpha: clamp(alpha, 0, 1),
    chroma: Math.max(0, chroma),
    hueDegrees: wrapDegrees(degrees),
    lightness: clamp(lightness, 0, 1),
  };
};

export const linearToSrgb = (channel: number): number => {
  const clamped = clamp(channel, 0, 1);
  if (clamped === 1) return 1;
  if (clamped <= 0.0031308) {
    return 12.92 * clamped;
  }

  return (1.055 * (clamped ** (1 / 2.4))) - 0.055;
};

export const isInLinearSrgbGamut = ({ blue, green, red }: LinearRgbColor): boolean => (
  red >= -1e-7
  && red <= 1 + 1e-7
  && green >= -1e-7
  && green <= 1 + 1e-7
  && blue >= -1e-7
  && blue <= 1 + 1e-7
);

export const isOklchInSrgbGamut = (parsed: ParsedOklch): boolean => isInLinearSrgbGamut(oklchToLinearSrgb(parsed));

// At fixed L and H, each LMS component before cubing is linear in C.
export const hueDirection = (degrees: number) => {
  const angle = degrees * (Math.PI / 180);
  const a = Math.cos(angle);
  const b = Math.sin(angle);
  return {
    l: 0.3963377774 * a + 0.2158037573 * b,
    m: -0.1055613458 * a - 0.0638541728 * b,
    s: -0.0894841775 * a - 1.291485548 * b,
  };
};
type Direction = ReturnType<typeof hueDirection>;
const cube = (x: number): number => x * x * x;

export const linearAt = (lightness: number, chroma: number, direction: Direction, alpha: number): LinearRgbColor => {
  const l = cube(lightness + direction.l * chroma);
  const m = cube(lightness + direction.m * chroma);
  const s = cube(lightness + direction.s * chroma);
  return {
    alpha,
    blue: -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
    green: -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    red: 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
  };
};

export const oklchToLinearSrgb = ({ alpha, chroma, hueDegrees, lightness }: ParsedOklch): LinearRgbColor =>
  linearAt(lightness, chroma, hueDirection(hueDegrees), alpha);

function searchBoundary(lightness: number, direction: Direction, high: number, allowNegativeRed: boolean): number {
  let low = 0;
  for (let i = 0; i < 26; i++) {
    const mid = (low + high) * 0.5;
    const sample = linearAt(lightness, mid, direction, 1);
    if (allowNegativeRed && sample.red < 0) sample.red = 0;
    if (isInLinearSrgbGamut(sample)) low = mid;
    else high = mid;
  }
  const safe = Math.max(0, low - 1e-9);
  return isInLinearSrgbGamut(linearAt(lightness, safe, direction, 1)) ? safe : low;
}

export const maxSrgbChroma = (lightness: number, hueDegrees: number, upperBound = 0.5): number => {
  if (lightness <= 0 || lightness >= 1 || upperBound <= 0) return 0;
  const high = Math.min(upperBound, 0.5);
  const hue = wrapDegrees(hueDegrees);
  const direction = hueDirection(hue);
  if (isInLinearSrgbGamut(linearAt(lightness, high, direction, 1))) return high;
  // Near blue the red channel can dip below zero and come back before green
  // hits zero or blue hits one. Check the far interval before the first exit.
  if (hue >= 250 && hue <= 270) {
    const far = searchBoundary(lightness, direction, high, true);
    if (isInLinearSrgbGamut(linearAt(lightness, far, direction, 1))) return far;
  }
  return searchBoundary(lightness, direction, high, false);
};

const gamutMappedLinearSrgb = (parsed: ParsedOklch): LinearRgbColor => {
  const { lightness, chroma, hueDegrees, alpha } = parsed;
  if (lightness <= 0 || lightness >= 1) {
    const channel = clamp(lightness, 0, 1);
    return { alpha, red: channel, green: channel, blue: channel };
  }
  const initial = oklchToLinearSrgb(parsed);
  if (chroma === 0 || isInLinearSrgbGamut(initial)) return initial;
  return linearAt(lightness, maxSrgbChroma(lightness, hueDegrees, chroma), hueDirection(hueDegrees), alpha);
};

export const oklchToSrgb = (parsed: ParsedOklch): RgbColor => {
  const mapped = gamutMappedLinearSrgb(parsed);

  return {
    alpha: mapped.alpha,
    blue: linearToSrgb(mapped.blue),
    green: linearToSrgb(mapped.green),
    red: linearToSrgb(mapped.red),
  };
};

// For gamut diagrams only: clipped pixels outside sRGB must be visibly marked.
export const oklchToClippedSrgb = (parsed: ParsedOklch): RgbColor => {
  const linear = oklchToLinearSrgb(parsed);
  return {
    alpha: parsed.alpha,
    red: linearToSrgb(linear.red),
    green: linearToSrgb(linear.green),
    blue: linearToSrgb(linear.blue),
  };
};

const toHexByte = (value: number): string => Math.round(clamp(value, 0, 1) * 255).toString(16).padStart(2, '0');

export const rgbToHex = ({ alpha, blue, green, red }: RgbColor): string => {
  const hex = `#${toHexByte(red)}${toHexByte(green)}${toHexByte(blue)}`;
  return alpha < 1 ? `${hex}${toHexByte(alpha)}` : hex;
};

const srgbChannelToLinear = (value: number): number => {
  if (value <= 0.04045) {
    return value / 12.92;
  }

  return ((value + 0.055) / 1.055) ** 2.4;
};

export const rgbToHsl = ({ alpha, blue, green, red }: RgbColor): HslColor => {
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  const delta = max - min;
  const lightness = (max + min) / 2;
  const saturation = delta === 0 ? 0 : delta / (1 - Math.abs((2 * lightness) - 1));

  let hueDegrees = 0;
  if (delta !== 0) {
    if (max === red) {
      hueDegrees = 60 * (((green - blue) / delta) % 6);
    } else if (max === green) {
      hueDegrees = 60 * (((blue - red) / delta) + 2);
    } else {
      hueDegrees = 60 * (((red - green) / delta) + 4);
    }
  }

  return {
    alpha,
    hueDegrees: wrapDegrees(hueDegrees),
    lightness,
    saturation,
  };
};

export const srgbToOklch = ({ alpha, blue, green, red }: RgbColor): ParsedOklch => {
  const linearRed = srgbChannelToLinear(red);
  // A neutral has equal LMS channels. Avoid matrix noise at white and gray.
  if (red === blue && red === green) {
    return { alpha: clamp(alpha, 0, 1), lightness: clamp(Math.cbrt(linearRed), 0, 1), chroma: 0, hueDegrees: 0 };
  }
  const linearGreen = srgbChannelToLinear(green);
  const linearBlue = srgbChannelToLinear(blue);

  const l = Math.cbrt((0.4122214708 * linearRed) + (0.5363325363 * linearGreen) + (0.0514459929 * linearBlue));
  const m = Math.cbrt((0.2119034982 * linearRed) + (0.6806995451 * linearGreen) + (0.1073969566 * linearBlue));
  const s = Math.cbrt((0.0883024619 * linearRed) + (0.2817188376 * linearGreen) + (0.6299787005 * linearBlue));

  const lightness = clamp((0.2104542553 * l) + (0.793617785 * m) - (0.0040720468 * s), 0, 1);
  const a = (1.9779984951 * l) - (2.428592205 * m) + (0.4505937099 * s);
  const b = (0.0259040371 * l) + (0.7827717662 * m) - (0.808675766 * s);
  const chroma = Math.hypot(a, b);

  return {
    alpha: clamp(alpha, 0, 1),
    chroma: chroma < 0.0001 ? 0 : chroma,
    hueDegrees: chroma < 0.0001 ? 0 : wrapDegrees(Math.atan2(b, a) * (180 / Math.PI)),
    lightness,
  };
};

const DARK_EDITOR_LUMINANCE = 0.045;
const LIGHT_EDITOR_LUMINANCE = 0.985;
const DARK_OUTLINE_RGB = '15, 23, 42';
const LIGHT_OUTLINE_RGB = '255, 255, 255';

export const relativeLuminanceFor = ({ blue, green, red }: RgbColor): number => {
  const linearRed = srgbChannelToLinear(red);
  const linearGreen = srgbChannelToLinear(green);
  const linearBlue = srgbChannelToLinear(blue);
  return (0.2126 * linearRed) + (0.7152 * linearGreen) + (0.0722 * linearBlue);
};

const compositeLuminanceFor = (foregroundLuminance: number, alpha: number, backgroundLuminance: number): number => (
  (foregroundLuminance * alpha) + (backgroundLuminance * (1 - alpha))
);

const outlineStrengthFor = (alpha: number): number => {
  if (alpha <= 0.08) {
    return 0.92;
  }

  if (alpha <= 0.16) {
    return 0.82;
  }

  if (alpha <= 0.3) {
    return 0.72;
  }

  if (alpha <= 0.5) {
    return 0.58;
  }

  return 0.42;
};

const outlineColorForTheme = (rgb: RgbColor, editorBackgroundLuminance: number): string => {
  const swatchLuminance = relativeLuminanceFor(rgb);
  const compositedLuminance = compositeLuminanceFor(swatchLuminance, rgb.alpha, editorBackgroundLuminance);
  const prefersDarkOutline = compositedLuminance > 0.56;
  const outlineRgb = prefersDarkOutline ? DARK_OUTLINE_RGB : LIGHT_OUTLINE_RGB;

  const contrastGap = Math.abs(compositedLuminance - editorBackgroundLuminance);
  const outlineStrength = contrastGap < 0.12
    ? Math.min(0.94, outlineStrengthFor(rgb.alpha) + 0.18)
    : outlineStrengthFor(rgb.alpha);

  return `rgba(${outlineRgb}, ${formatNumber(outlineStrength, 2)})`;
};

// Keep a compact percentage unless it would change the alpha byte or
// collapse a partial opacity to an endpoint. A unitless number round-trips
// exactly, even where multiplying and dividing by 100 loses precision.
export const formatAlphaCss = (alpha: number, digits = 2): string => {
  if (alpha >= 1) return '';
  const full = alpha * 100;
  const percent = formatNumber(full, digits);
  const rounded = Number(percent) / 100;
  const safe = rounded < 1 && (rounded > 0 || alpha === 0)
    && Math.round(rounded * 255) === Math.round(alpha * 255);
  if (safe) return ` / ${percent}%`;
  return full / 100 === alpha ? ` / ${full}%` : ` / ${alpha}`;
};

// Keep common output short. Add precision only when rounding would change
// a displayed channel or move an in-gamut color outside the boundary.
export const formatNormalizedOklch = (color: ParsedOklch): string => {
  const { alpha, chroma, hueDegrees, lightness } = color;
  const render = (digits: number) => {
    const opacity = formatAlphaCss(alpha, digits);
    return `oklch(${formatNumber(lightness * 100, digits)}% ${formatNumber(chroma, Math.max(4, digits))} ${formatNumber(hueDegrees, digits)}${opacity})`;
  };
  const short = render(2);
  const rounded = parseOklch(short)!;
  if (rounded.lightness === lightness && rounded.chroma === chroma &&
      rounded.hueDegrees === hueDegrees && rounded.alpha === alpha) return short;
  const inside = isOklchInSrgbGamut(color);
  const hex = rgbToHex(oklchToSrgb(color));
  const matches = (candidate: ParsedOklch) => isOklchInSrgbGamut(candidate) === inside
    && rgbToHex(oklchToSrgb(candidate)) === hex;
  if (matches(rounded)) return short;
  const medium = render(6);
  return matches(parseOklch(medium)!) ? medium : render(10);
};

export const formatRgbCss = ({ alpha, blue, green, red }: RgbColor): string => {
  return `rgb(${Math.round(clamp(red, 0, 1) * 255)} ${Math.round(clamp(green, 0, 1) * 255)} ${Math.round(clamp(blue, 0, 1) * 255)}${formatAlphaCss(alpha)})`;
};

export const formatHslCss = ({ alpha, hueDegrees, lightness, saturation }: HslColor): string => {
  return `hsl(${formatNumber(hueDegrees, 2)} ${formatNumber(saturation * 100, 2)}% ${formatNumber(lightness * 100, 2)}%${formatAlphaCss(alpha)})`;
};

export const resolveSwatch = (input: string): ResolvedSwatch | null => {
  const parsed = parseOklch(input);
  if (!parsed) {
    return null;
  }

  const rgb = oklchToSrgb(parsed);
  return {
    darkBorderColor: outlineColorForTheme(rgb, DARK_EDITOR_LUMINANCE),
    hex: rgbToHex(rgb),
    lightBorderColor: outlineColorForTheme(rgb, LIGHT_EDITOR_LUMINANCE),
    normalized: formatNormalizedOklch(parsed),
    rgb,
  };
};
