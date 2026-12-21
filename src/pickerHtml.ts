import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Loaded once on first use. Only host-generated values enter the template.
// Authored CSS travels over the webview message channel, never through HTML.
let template: string | undefined;
export const pickerHtml = (cspSource: string, scriptUri: string, nonce: string): string => {
  template ??= readFileSync(join(__dirname, '..', 'media', 'picker.html'), 'utf8');
  return template.replaceAll('{{nonce}}', () => nonce)
    .replace('{{cspSource}}', () => cspSource)
    .replace('{{scriptUri}}', () => scriptUri);
};
