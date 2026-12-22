import { maxSrgbChroma } from './color';
import { paintPlane } from './plane';

export * from './siteColor';
export { rgbToHex, relativeLuminanceFor } from './color';

// The outline always marks the sRGB fallback. P3 changes the striped area.
// Share pixel generation between the worker and browsers without module workers.
interface RasterRequest {
  key: string;
  hue: number;
  scale: number;
  width: number;
  height: number;
  p3?: boolean;
}

export const gamutRaster = ({ key, hue, scale, width, height, p3 }: RasterRequest) => {
  const pixels = new Uint8ClampedArray(width * height * 4);
  const boundary = [];
  for (let y = 0; y < height; y++) {
    const lightness = 1 - y / (height - 1);
    const limit = maxSrgbChroma(lightness, hue, 0.5);
    boundary.push(`${y ? 'L' : 'M'}${limit / scale * 256},${y / (height - 1) * 176}`);
  }
  paintPlane(pixels, width, height, hue, scale, false, p3);
  return { key, width, height, pixels, boundary: boundary.join(' ') };
};
