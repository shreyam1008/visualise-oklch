import { detectDocumentColors } from '../src/picker';
import { scanOklchFunctions } from '../src/scanner';

function measure(label: string, run: () => number, expected: number) {
  const times = [];
  for (let i = 0; i < 36; i++) {
    const start = performance.now();
    const count = run();
    const elapsed = performance.now() - start;
    if (count !== expected) throw new Error(`${label} returned ${count}, expected ${expected}`);
    if (i >= 5) times.push(elapsed);
  }
  times.sort((a,b) => a-b);
  console.log(label, 'median', times[15]!.toFixed(3), 'p95', times[29]!.toFixed(3), 'ms');
}
console.log(process.version, '5 warmups, 31 measurements');
for (const count of [500, 10_000]) {
  for (const kind of ['repeat', 'distinct', 'wide']) {
    const text = Array.from({length:count}, (_, i) =>
      `oklch(60% ${kind === 'wide' ? '.35' : '.05'} ${kind === 'repeat' ? 20 : i/30})`).join(';');
    measure(`${count} ${kind}`, () => detectDocumentColors(text).length, count);
  }
}
for (const count of [500, 1000, 2000, 4000]) {
  const text = 'oklch('.repeat(count);
  measure(`${count} incomplete`, () => scanOklchFunctions(text).length, 0);
}
