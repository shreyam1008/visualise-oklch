import { expect, test } from 'bun:test';
import { isOklchInSrgbGamut, oklchToClippedSrgb } from '../src/color';
import { paintPlane } from '../src/plane';
import { gamutRaster } from '../src/site';

test('background gamut raster returns transferable pixels and correct neutral endpoints', async () => {
  const worker = new Worker(new URL('../docs/gamut-worker.js', import.meta.url).href);
  try {
    const result = await new Promise<{ key: string; pixels: Uint8ClampedArray; boundary: string }>((resolve, reject) => {
      worker.addEventListener('message', event => resolve(event.data));
      worker.addEventListener('error', event => reject(new Error(event.message)));
      // A dedicated Worker is not a Window; targetOrigin does not apply.
      // eslint-disable-next-line unicorn/require-post-message-target-origin
      worker.postMessage({ key: '270/0.4', hue: 270, scale: .4, width: 64, height: 44 });
    });
    expect(result.key).toBe('270/0.4');
    expect(result.pixels).toBeInstanceOf(Uint8ClampedArray);
    expect(result.pixels.length).toBe(64 * 44 * 4);
    expect(Array.from(result.pixels.slice(0, 4))).toEqual([255, 255, 255, 255]);
    expect(Array.from(result.pixels.slice(43 * 64 * 4, 43 * 64 * 4 + 4))).toEqual([0, 0, 0, 255]);
    expect(result.boundary.startsWith('M')).toBe(true);
    expect(result.boundary.split(' ')).toHaveLength(44);
    expect(result.boundary).not.toMatch(/NaN|Infinity/);
  } finally { worker.terminate(); }
});

test('worker-free map changes P3 shading and keeps the sRGB boundary', () => {
  const request = { key: '29/0.4', hue: 29, scale: .4, width: 41, height: 101 };
  const standard = gamutRaster(request);
  const wider = gamutRaster({ ...request, p3: true });
  // L=.62, C=.27, H=29
  const pixel = (38 * request.width + 27) * 4;
  expect(wider.boundary).toBe(standard.boundary);
  expect(wider.pixels[pixel]).toBe(255);
  expect(standard.pixels[pixel]).toBeLessThan(50);
});

test('picker raster stays within one byte of full-precision sRGB shading, including stripes', () => {
  const width = 180;
  const height = 120;
  const pixels = new Uint8ClampedArray(width * height * 4);
  const expected = new Uint8ClampedArray(4);
  for (const hueDegrees of [0, 29, 140, 264.05, 315]) {
    paintPlane(pixels, width, height, hueDegrees, .4, true);
    let largestError = 0;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const sample = { lightness: 1 - y / (height - 1), chroma: x / (width - 1) * .4, hueDegrees, alpha: 1 };
        const rgb = oklchToClippedSrgb(sample);
        const striped = !isOklchInSrgbGamut(sample);
        const stripe = (x + y) % 8 < 3 ? 30 : 90;
        const shade = (value: number) => striped ? value * 255 * .4 + stripe : value * 255;
        expected.set([shade(rgb.red), shade(rgb.green), shade(rgb.blue), 255]);
        const offset = (y * width + x) * 4;
        for (let channel = 0; channel < 4; channel++) {
          largestError = Math.max(largestError, Math.abs(pixels[offset + channel]! - expected[channel]!));
        }
      }
    }
    expect(largestError).toBeLessThanOrEqual(1);
  }
});
