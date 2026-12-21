import { maxSrgbChroma, paintPlane } from './color-tools.js?v=3';

// Rasterization never blocks pointer handling or the linked format fields.
self.onmessage = ({ data: { key, hue, scale, width, height } }) => {
  const pixels = new Uint8ClampedArray(width * height * 4);
  const boundary = [];
  for (let y = 0; y < height; y++) {
    const lightness = 1 - y / (height - 1);
    const limit = maxSrgbChroma(lightness, hue, 0.5);
    boundary.push(`${y ? 'L' : 'M'}${limit / scale * 256},${y / (height - 1) * 176}`);
  }
  paintPlane(pixels, width, height, hue, scale);
  self.postMessage({ key, width, height, pixels, boundary: boundary.join(' ') }, [pixels.buffer]);
};
