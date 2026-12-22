import { describe, expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const docsRoot = resolve(import.meta.dir, '..', 'docs');
const repoRoot = resolve(import.meta.dir, '..');
const indexHtml = readFileSync(resolve(docsRoot, 'index.html'), 'utf8');

describe('docs site', () => {
  test('keeps the standalone picker demo honestly labeled', () => {
    const demo = readFileSync(resolve(docsRoot, 'picker-demo.html'), 'utf8');
    expect(demo).toContain('Applied to this demo only. No file changed.');
    expect(demo).toContain('id="plane"');
    expect(demo).toContain('id="apply"');
    expect(demo).toContain('href="./#playground"');
    expect(demo).not.toContain('src="demo-client.js"');
  });
  test('machine-readable entities describe the real tool and tutorial without rating claims', () => {
    const blocks = [...indexHtml.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
    const entities = blocks.flatMap(match => {
      const value = JSON.parse(match[1] ?? '{}');
      return value['@graph'] ?? [value];
    });
    const converter = entities.find(entity => entity['@type'] === 'WebApplication');
    expect(converter?.url).toBe('https://visualise-oklch.shreyam1008.com.np/#playground');
    expect(entities.some(entity => Array.isArray(entity['@type']) && entity['@type'].includes('LearningResource'))).toBe(true);
    expect(JSON.stringify(entities)).not.toContain('aggregateRating');
    expect(readFileSync(resolve(docsRoot, 'llms.txt'), 'utf8')).toContain('#lightness-lab');
  });
  test('ships essential crawler assets', () => {
    expect(existsSync(resolve(docsRoot, '.nojekyll'))).toBe(true);
    expect(existsSync(resolve(docsRoot, 'logo-mark.svg'))).toBe(true);
    expect(existsSync(resolve(docsRoot, 'robots.txt'))).toBe(true);
    expect(existsSync(resolve(docsRoot, 'sitemap.xml'))).toBe(true);
    expect(existsSync(resolve(docsRoot, 'site.webmanifest'))).toBe(true);
    expect(existsSync(resolve(docsRoot, 'og.svg'))).toBe(true);
  });

  test('uses a LinkedIn-compatible sharing image', () => {
    const imageUrl = 'https://visualise-oklch.shreyam1008.com.np/og.png';
    const image = readFileSync(resolve(docsRoot, 'og.png'));
    expect(indexHtml).toContain(`property="og:image" content="${imageUrl}"`);
    expect(indexHtml).toContain(`name="twitter:image" content="${imageUrl}"`);
    expect(indexHtml).toContain('property="og:image:type" content="image/png"');
    expect(image.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))).toBe(true);
    expect(image.readUInt32BE(16)).toBe(1200);
    expect(image.readUInt32BE(20)).toBe(630);
    expect(image.byteLength).toBeLessThan(5_000_000);
  });

  test('contains canonical SEO metadata', () => {
    expect(indexHtml).toContain('rel="canonical" href="https://visualise-oklch.shreyam1008.com.np/"');
    expect(indexHtml).toContain('Visualise OKLCH');
    expect(indexHtml).toContain('Open VSX');
    expect(indexHtml).toContain('google-site-verification');
    expect(indexHtml).toContain('Shreyam Adhikari');
    expect(indexHtml).toContain('"@type": "SoftwareApplication"');
    expect(indexHtml).toContain('name="description"');
    expect(indexHtml).toContain('property="og:image"');
  });

  test('keeps the landing page focused on the converter, lightness lab and extension', () => {
    const sections: string[] = [];
    const heroLinks: string[] = [];
    new HTMLRewriter()
      .on('main > section[id]', { element(node) { sections.push(node.getAttribute('id')!); } })
      .on('.hero a[href]', { element(node) { heroLinks.push(node.getAttribute('href')!); } })
      .transform(indexHtml);
    expect(sections).toEqual(['playground', 'lightness-lab', 'install']);
    expect(heroLinks).toContain('#playground');
    expect(heroLinks).toContain('#install');
    expect(indexHtml).toContain('href="./picker-demo.html"');
    expect(indexHtml).toContain('data-gamut-space');
    expect(indexHtml).toContain('data-fit-gamut');
    expect(indexHtml).toContain('data-oklch-ramp');
    expect(indexHtml).toContain('data-hsl-ramp');
  });

  test('keeps attribution compact in the footer', () => {
    expect(indexHtml).toContain('shreyam1008.com.np');
    expect(indexHtml).toContain('SwiftlyDaniel/oklch-color-visualiser');
    expect(indexHtml).toContain('Original idea credit:');
    expect(indexHtml).not.toContain('section class="section credit-section"');
    expect(indexHtml).not.toContain('maintained fork of SwiftlyDaniel');
  });

  test('uses docs as the Pages root without a JavaScript redirect', () => {
    expect(existsSync(resolve(repoRoot, 'index.html'))).toBe(false);
    expect(indexHtml).not.toContain('window.location.replace');
  });
});

test('built picker demo contains one page and a working bridge script', () => {
  const demo = readFileSync(resolve(docsRoot, 'picker-demo.html'), 'utf8');
  expect(demo.match(/<main>/g)).toHaveLength(1);
  expect(demo.match(/<script data-cfasync="false" nonce="site-demo">/g)).toHaveLength(2);
  expect(demo).toContain('window.acquireVsCodeApi');
  expect(demo).not.toContain('{{nonce}}');
});

test('site loads the converter once and keeps its controls, labels and anchors connected', () => {
  const source = readFileSync(resolve(docsRoot, 'app.js'), 'utf8');
  const hooks = new Set([...source.matchAll(/\[(data-[\w-]+)(?=[=\]])/g)].map(match => match[1]!));
  // HTMLRewriter can skip SVG <desc> nodes. Include their accessible IDs.
  const allIds = [...indexHtml.matchAll(/\sid="([^"]+)"/g)].map(match => match[1]);
  const ids = new Set(allIds);
  expect(ids.size).toBe(allIds.length);
  const references = new Set<string>();
  let appScripts = 0;
  new HTMLRewriter().on('*', {
    element(element) {
      for (const [name, value] of element.attributes) {
        hooks.delete(name);
        if (name === 'href' && value.startsWith('#')) references.add(value.slice(1));
        if (['aria-labelledby', 'aria-describedby', 'aria-controls', 'for'].includes(name)) {
          for (const id of value.split(/\s+/)) references.add(id);
        }
      }
      if (element.tagName === 'script' && element.getAttribute('src')?.split('?')[0] === './app.min.js') {
        expect(element.getAttribute('type')).toBe('module');
        expect(element.getAttribute('data-cfasync')).toBe('false');
        appScripts++;
      }
    },
  }).transform(indexHtml);
  expect(appScripts).toBe(1);
  expect([...hooks]).toEqual([]);
  expect([...references].filter(id => !ids.has(id))).toEqual([]);
});
