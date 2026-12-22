import { createHash } from 'node:crypto';
import { cp, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const canonicalUrl = 'https://visualise-oklch.shreyam1008.com.np/';
const repoRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const docsRoot = join(repoRoot, 'docs');
const outputRoot = join(repoRoot, 'site-dist');

const requestedUrl = new URL(process.argv[2] || canonicalUrl);
if (requestedUrl.protocol !== 'https:') {
  throw new Error('Pages base URL must use HTTPS.');
}
requestedUrl.search = '';
requestedUrl.hash = '';
requestedUrl.pathname = `${requestedUrl.pathname.replace(/\/$/, '')}/`;
const pagesUrl = requestedUrl.toString();

await rm(outputRoot, { recursive: true, force: true });
await cp(docsRoot, outputRoot, { recursive: true });
await cp(join(repoRoot, 'images'), join(outputRoot, 'images'), { recursive: true });
await cp(join(repoRoot, 'examples'), join(outputRoot, 'examples'), { recursive: true });

for (const relativePath of ['index.html', 'robots.txt', 'sitemap.xml', 'site.webmanifest', 'llms.txt',
  'oklch-to-hex/index.html', 'oklch-to-hex/guide.md', 'tailwind-palette/index.html', 'tailwind-palette/guide.md',
  'extension/index.html', 'extension/guide.md', 'openapi.json', '.well-known/api-catalog', '.well-known/ai-catalog.json',
  '.well-known/agent-skills/visualise-oklch/SKILL.md']) {
  const outputPath = join(outputRoot, relativePath);
  const source = await readFile(outputPath, 'utf8');
  if (!source.includes(canonicalUrl)) {
    throw new Error(`${relativePath} does not contain the canonical URL token.`);
  }
  await writeFile(outputPath, source.replaceAll(canonicalUrl, pagesUrl));
}

// Publish the verified GitHub release, even while a newer package is in review.
const product = JSON.parse(await readFile(join(repoRoot, 'product.json'), 'utf8'));
const channel = name => product.distributions.find(item => item.channel === name && item.status === 'live');
const version = channel('Git tag').version;
const json = (path, data) => writeFile(join(outputRoot, path), JSON.stringify(data, null, 2) + '\n');
await json('extension.json', {
  id: 'shreyam1008.visualise-oklch',
  version,
  marketplace: channel('Visual Studio Marketplace').url,
  openVsx: channel('Open VSX').url,
  vsix: `${product.repository}/releases/download/v${version}/visualise-oklch-${version}.vsix`,
});

const skillPath = '.well-known/agent-skills/visualise-oklch/SKILL.md';
const skill = await readFile(join(outputRoot, skillPath), 'utf8');
await json('.well-known/agent-skills/index.json', {
  $schema: 'https://schemas.agentskills.io/discovery/0.2.0/schema.json',
  skills: [{
    name: 'visualise-oklch',
    type: 'skill-md',
    description: skill.match(/^description: (.+)$/m)[1],
    url: new URL(skillPath, pagesUrl).pathname,
    digest: 'sha256:' + createHash('sha256').update(skill).digest('hex'),
  }],
});

console.log(`Prepared ${outputRoot} for ${pagesUrl}`);
