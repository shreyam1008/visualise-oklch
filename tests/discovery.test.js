import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import worker from '../docs/_worker.js';

const read = file => readFileSync(new URL('../docs/' + file, import.meta.url), 'utf8');
const origin = 'https://visualise-oklch.shreyam1008.com.np';
const assets = {
  fetch(request) {
    const path = new URL(request.url).pathname;
    return new Response(request.method === 'HEAD' ? null : path, {
      headers: { 'Content-Type': 'text/html', Vary: 'Accept-Encoding' },
    });
  },
};
const request = (path, accept, method = 'GET') => worker.fetch(
  new Request(origin + path, { headers: { accept }, method }), { ASSETS: assets },
);

test('all sitemap pages and their install links are present in static HTML', () => {
  const paths = JSON.parse(read('_routes.json')).include;
  expect(paths).toEqual(['/', '/extension/', '/oklch-to-hex/', '/tailwind-palette/']);
  const sitemap = [...read('sitemap.xml').matchAll(/<loc>(.*?)<\/loc>/g)].map(match => match[1]);
  expect(sitemap).toEqual(paths.map(path => origin + path));
  for (const path of paths) {
    const page = read(path.slice(1) + 'index.html');
    expect(page).toContain('rel="canonical" href="' + origin + path + '"');
    expect(page.match(/<h1\b/g)).toHaveLength(1);
    expect(page).not.toContain('noindex');
    expect(page).toContain('href="https://marketplace.visualstudio.com/items?itemName=shreyam1008.visualise-oklch"');
    expect(page).toContain('href="https://open-vsx.org/extension/shreyam1008/visualise-oklch"');
  }
});

test('HTML stays the default, and only the requested page can serve Markdown', async () => {
  for (const accept of ['*/*', 'text/html', 'text/markdown;q=0', 'text/markdown;q=0.2, text/html', 'text/markdown;q=oops']) {
    const page = await request('/?color=red', accept);
    expect(page.headers.get('Content-Type')).toBe('text/html');
    expect(page.headers.get('Vary')).toBe('Accept-Encoding, Accept');
    expect(page.headers.get('Link')).toContain('rel="api-catalog"');
    expect(page.headers.get('Link')).not.toContain('rel="canonical"');
    expect(await page.text()).toBe('/');
  }
  for (const [path, alternate] of [['/', '/llms.txt'], ['/extension/', '/extension/guide.md'],
    ['/oklch-to-hex/', '/oklch-to-hex/guide.md'], ['/tailwind-palette/', '/tailwind-palette/guide.md']]) {
    const response = await request(path, 'text/markdown, text/html;q=0.5');
    expect(response.headers.get('Content-Type')).toContain('text/markdown');
    expect(response.headers.get('Content-Location')).toBe(alternate);
    expect(response.headers.get('Link')).toContain('<' + origin + path + '>; rel="canonical"');
    expect(await response.text()).toBe(alternate);
    expect(read(alternate.slice(1))).toContain('shreyam1008.visualise-oklch');
    expect((await request(path, 'text/markdown', 'HEAD')).body).toBeNull();
  }
  expect(await (await request('/missing', 'text/markdown')).text()).toBe('/missing');
  expect(await (await request('/', 'text/markdown', 'POST')).text()).toBe('/');
});

test('advertised discovery resources identify the color skill and the API description', () => {
  const { entries } = JSON.parse(read('.well-known/ai-catalog.json'));
  for (const entry of entries) {
    const url = new URL(entry.url);
    expect(url.origin).toBe(origin);
    if (url.pathname.endsWith('/SKILL.md')) {
      expect(entry.type).toBe('text/markdown; profile="urn:air:agent-skills"');
      expect(read(url.pathname.slice(1))).toContain('convert_css_color');
    } else {
      expect(Object.keys(JSON.parse(read(url.pathname.slice(1))).paths)).toContain('/extension.json');
    }
  }
});
