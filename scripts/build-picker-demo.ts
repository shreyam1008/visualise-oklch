// Use the extension UI with a browser-only host bridge and site navigation.
import { pickerHtml } from '../src/pickerHtml';
const result = await Bun.build({ entrypoints: ['./src/pickerClient.ts'], target: 'browser', minify: true });
if (!result.success) { throw new Error('Picker demo build failed'); }
const client = (await result.outputs[0]!.text()).replaceAll('</script', '<\\/script');
const navigation = `<nav aria-label="Visualise OKLCH">
  <a href="./"><strong>Visualise OKLCH</strong></a>
  <a id="open-converter" href="./#playground">Open color in converter</a>
  <a href="./#install">Install extension</a>
</nav>`;
const theme = `
:root {
  color-scheme:dark;
  --vscode-editor-background:#0c0f19;
  --vscode-foreground:#f6f7fb;
  --vscode-descriptionForeground:#bec7d9;
  --vscode-panel-border:#515e76;
  --vscode-input-foreground:#f6f7fb;
  --vscode-input-background:#191e2b;
  --vscode-input-border:#64738d;
  --vscode-button-background:#57f5bd;
  --vscode-button-foreground:#061813;
  --vscode-button-secondaryBackground:#273143;
  --vscode-focusBorder:#57f5bd;
}
#gamut { min-height: 38px; }
#status { min-height: 3em; }
nav { max-width:560px; margin:0 auto 18px; display:flex; flex-wrap:wrap; align-items:center; gap:0 18px; border-bottom:1px solid var(--vscode-panel-border); }
nav a { display:inline-flex; align-items:center; min-height:44px; color:#b4e8e1; text-underline-offset:.2em; }
nav a:first-child { margin-right:auto; color:inherit; font-size:18px; letter-spacing:-.04em; text-decoration:none; }
nav a:hover { color:var(--vscode-focusBorder); }
@media(max-width:520px) { nav a:first-child { width:100%; } }
`;
const bridge = `let saved;
const converter = document.querySelector('#open-converter');
window.acquireVsCodeApi = () => ({
 getState: () => saved,
 setState: value => {
  saved = value;
  converter.href = './?color=' + encodeURIComponent(document.querySelector('#output').textContent) + '#playground';
 },
 postMessage: message => {
  if (message.type === 'ready') setTimeout(() => {
   window.dispatchEvent(new MessageEvent('message', {data:{type:'init',id:'website-demo',source:'oklch(62% 0.35 260 / 80%)'}}));
   document.querySelector('#status').textContent = 'Browser demo. Changes and favorites last until you reload. No file is connected.';
  }, 0);
  if (message.type === 'apply') {
   const source = document.querySelector('#output').textContent;
   window.dispatchEvent(new MessageEvent('message', {data:{type:'applied',source}}));
   document.querySelector('#status').textContent = 'Applied to this demo only. No file changed. In VS Code, Apply makes one undoable edit.';
  }
 }
});`;
const html = pickerHtml(`${import.meta.dir}/../media/picker.html`, '', 'demo-client.js', 'site-demo')
 .replace('<title>OKLCH Color</title>', '<title>Visualise OKLCH custom picker — browser demo</title><meta name="robots" content="noindex"><meta name="description" content="Try the Visualise OKLCH editor in the browser. Compare gamut limits and contrast, edit colors and copy CSS or Tailwind v4 tokens.">')
 .replace('</style>', () => theme + '</style>')
 .replace('<body>', () => '<body>' + navigation)
 .replace('<h1>OKLCH Color</h1>', '<h1>Picker demo</h1>')
 .replaceAll('in this workspace', 'until reload')
 .replace('<script nonce="site-demo" src="demo-client.js"></script>', () => `<script data-cfasync="false" nonce="site-demo">${bridge}</script><script data-cfasync="false" nonce="site-demo">${client}</script>`)
 .replaceAll('Changes preview here. Apply writes one undoable edit.', 'Apply updates the original swatch for this demo only.')
 .replaceAll('Reset to the document color.', 'Reset to the original swatch.');
await Bun.write('./docs/picker-demo.html', html);
console.log('Built demo from actual extension picker HTML and client.');
