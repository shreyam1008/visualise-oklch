import { gamutRaster } from './color-tools.js?v=3';

self.onmessage = ({ data }) => {
  const result = gamutRaster(data);
  self.postMessage(result, [result.pixels.buffer]);
};
