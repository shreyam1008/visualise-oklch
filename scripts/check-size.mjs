import { statSync } from 'node:fs';

const check = (label, bytes, limit) => {
  console.log(`${label} uses ${bytes} of ${limit} bytes`);
  if (bytes > limit) throw new Error(`${label} exceeds the release budget`);
};
const size = path => statSync(path).size;
check('Production JS', size('dist/extension.js') + size('dist/picker.js'), 35 * 1024);
if (process.argv[2]) check('VSIX', size(process.argv[2]), 100 * 1024);
