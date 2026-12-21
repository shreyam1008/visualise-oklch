import {
  formatHslCss,
  formatNormalizedOklch,
  formatRgbCss,
  oklchToSrgb,
  parseOklch,
  rgbToHex,
  rgbToHsl,
  srgbToOklch,
  type ParsedOklch,
  type RgbColor,
} from './color';
import { visitOklchFunctions } from './scanner';

export interface ColorPresentationEntry {
  label: string;
  text: string;
}

export interface DetectedDocumentColor {
  end: number;
  parsed: ParsedOklch;
  rgb: RgbColor;
  source: string;
  start: number;
}

export interface LocatedOklchLiteral {
  end: number;
  parsed: ParsedOklch;
  source: string;
  start: number;
}

export const detectDocumentColors = (text: string, maxMatches = Number.POSITIVE_INFINITY): DetectedDocumentColor[] => {
  const matches: DetectedDocumentColor[] = [];
  const literals = new Map<string, { parsed: ParsedOklch; rgb: RgbColor } | null>();

  if (maxMatches <= 0) return matches;
  visitOklchFunctions(text, 0, (source, start, end) => {
    let resolved = literals.get(source);
    if (resolved === undefined) {
      const parsed = parseOklch(source);
      resolved = parsed ? { parsed, rgb: oklchToSrgb(parsed) } : null;
      if (literals.size < 1024) literals.set(source, resolved);
    }
    if (resolved) matches.push({ end, parsed: resolved.parsed, rgb: resolved.rgb, source, start });
    return matches.length < maxMatches;
  });

  return matches;
};

export const isPickerColor = (value: unknown): value is ParsedOklch => {
  if (!value || typeof value !== 'object') { return false; }
  const color = value as ParsedOklch;
  return [color.lightness, color.chroma, color.hueDegrees, color.alpha].every((channel) => Number.isFinite(channel))
    && color.lightness >= 0 && color.lightness <= 1 && color.chroma >= 0
    && color.hueDegrees >= 0 && color.hueDegrees <= 360 && color.alpha >= 0 && color.alpha <= 1;
};

export const findOklchAtOffset = (
  text: string,
  offset: number,
  searchRadius = Number.POSITIVE_INFINITY,
): LocatedOklchLiteral | null => {
  const safeOffset = Math.max(0, Math.min(text.length, offset));
  const bounded = Number.isFinite(searchRadius);
  const radius = bounded ? Math.max(0, searchRadius) : text.length;
  const windowStart = Math.max(0, safeOffset - radius);
  const windowEnd = Math.min(text.length, safeOffset + radius);

  // A hover needs one match. Stop before scanning the rest of a dense line.
  let found: LocatedOklchLiteral | null = null;
  visitOklchFunctions(text.slice(windowStart, windowEnd), windowStart, (source, start, end) => {
    if (start > safeOffset) return false;
    if (end < safeOffset) return;
    const parsed = parseOklch(source);
    if (parsed) found = { end, parsed, source, start };
    return false;
  });
  return found;
};

export const buildColorPresentationEntries = (rgb: RgbColor, source?: string): ColorPresentationEntry[] => {
  const original = source ? parseOklch(source) : null;
  const preview = original ? oklchToSrgb(original) : null;
  // The native picker works in sRGB. Merely opening it (or changing alpha)
  // must not destroy authored chroma, hue, precision, or missing components.
  // VS Code's picker quantizes the supplied RGB channels to 8-bit values.
  const sameRgb = preview && Math.round(preview.red * 255) === Math.round(rgb.red * 255)
    && Math.round(preview.green * 255) === Math.round(rgb.green * 255)
    && Math.round(preview.blue * 255) === Math.round(rgb.blue * 255);
  const oklch = sameRgb && original && source
    ? buildOklchEdit(source, { ...original, alpha: rgb.alpha })
    : formatNormalizedOklch(srgbToOklch(rgb));
  const seen = new Set<string>();
  const entries = [
    oklch,
    rgbToHex(rgb),
    formatRgbCss(rgb),
    formatHslCss(rgbToHsl(rgb)),
  ];

  return entries.flatMap((text) => {
    if (seen.has(text)) {
      return [];
    }

    seen.add(text);
    return [{ label: text, text }];
  });
};

export const buildOklchEdit = (source: string, next: ParsedOklch): string => {
  const original = parseOklch(source);
  if (!original) {
    return formatNormalizedOklch(next);
  }
  const keys = ['lightness', 'chroma', 'hueDegrees', 'alpha'] as const;
  const open = source.indexOf('(') + 1;
  const close = source.lastIndexOf(')');
  let index = 0;
  let body = source.slice(open, close).replaceAll(/[^\s/]+/g, token => {
    const key = keys[index++]!;
    if (next[key] === original[key]) return token;
    const unit = token.match(/(?:%|deg|grad|rad|turn)$/i)?.[0] ?? '';
    if (key === 'alpha') {
      const percent = next.alpha * 100;
      return unit === '%' && percent / 100 === next.alpha ? `${percent}%` : String(next.alpha);
    }
    let value = next[key];
    if (key === 'hueDegrees') {
      if (/turn/i.test(unit)) value /= 360;
      if (/grad/i.test(unit)) value /= 0.9;
      if (/^rad$/i.test(unit)) value *= Math.PI / 180;
    } else if (unit === '%') value *= key === 'chroma' ? 250 : 100;
    return String(Number(value.toPrecision(12))) + unit;
  });
  if (next.alpha !== original.alpha) {
    if (next.alpha === 1) body = body.replace(/\s*\/[^/]*$/, '');
    else if (index === 3) {
      const percent = next.alpha * 100;
      body = body.trimEnd() + ` / ${percent / 100 === next.alpha ? `${percent}%` : next.alpha}`;
    }
  }
  return source.slice(0, open) + body + source.slice(close);
};
