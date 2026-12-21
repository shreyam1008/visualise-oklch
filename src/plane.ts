import { hueDirection, isInLinearSrgbGamut, linearAt, linearToSrgb } from './color';
import { containsP3 } from './tools';

// One shared raster path for the web worker and the editor. Quantization here
// affects the background diagram only. Numeric colors always use full precision.
let bytes: Uint8ClampedArray | undefined;
export function paintPlane(pixels: Uint8ClampedArray, width: number, height: number,
  hue: number, scale: number, editor = false, p3 = false): void {
  const gamma = bytes ??= Uint8ClampedArray.from({ length: 16385 }, (_, i) => linearToSrgb(i / 16384) * 255);
  const byte = (n: number) => gamma[Math.min(16384, Math.max(0, Math.round(n * 16384)))]!;
  const direction = hueDirection(hue);
  let offset = 0;
  for (let y = 0; y < height; y++) {
    const lightness = 1 - y / (height - 1);
    for (let x = 0; x < width; x++) {
      const rgb = linearAt(lightness, x / (width - 1) * scale, direction, 1);
      if (p3 ? containsP3(rgb) : isInLinearSrgbGamut(rgb)) {
        pixels[offset++] = byte(rgb.red);
        pixels[offset++] = byte(rgb.green);
        pixels[offset++] = byte(rgb.blue);
      } else if (editor) {
        const stripe = (x + y) % 8 < 3 ? 30 : 90;
        pixels[offset++] = byte(rgb.red) * .4 + stripe;
        pixels[offset++] = byte(rgb.green) * .4 + stripe;
        pixels[offset++] = byte(rgb.blue) * .4 + stripe;
      } else {
        const stripe = (x + y) % 12 < 3;
        pixels[offset++] = stripe ? 47 : 19;
        pixels[offset++] = stripe ? 58 : 27;
        pixels[offset++] = stripe ? 76 : 42;
      }
      pixels[offset++] = 255;
    }
  }
}
