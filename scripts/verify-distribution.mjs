import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const root = new URL('../', import.meta.url);
const read = path => readFileSync(new URL(path, root), 'utf8');

export function assertVersion(source, actual, expected) {
  if (!actual || actual !== expected) {
    throw new Error(`${source}: expected ${expected}, observed ${actual ?? 'missing version'}`);
  }
}

export function checkSite(html, expected, product, downloadVersion = expected) {
  const versions = [...html.matchAll(/"softwareVersion"\s*:\s*"([^"]+)"/g)].map(match => match[1]);
  if (versions.length === 0) throw new Error('site: missing softwareVersion');
  for (const version of versions) assertVersion('site softwareVersion', version, expected);
  const tags = [...html.matchAll(/\/releases\/tag\/v([^"\s<>]+)/g)].map(match => match[1]);
  for (const tag of tags) assertVersion('site release link', tag, downloadVersion);
  if (!html.includes(`${product.repository}/releases/tag/v${downloadVersion}`)) throw new Error('site: missing release link');
  const labels = [...html.matchAll(/\bv(\d+\.\d+\.\d+) release\b( candidate\b)?/g)];
  if (labels.length === 0) throw new Error('site: missing visible release version');
  for (const [, label, candidate] of labels) {
    assertVersion('site visible release', label, expected);
    if (Boolean(candidate) !== (downloadVersion !== expected)) throw new Error('site: incorrect release candidate label');
  }
  for (const channel of ['Open VSX', 'Visual Studio Marketplace']) {
    const store = product.distributions.find(item => item.channel === channel);
    if (!store || !html.includes(`href="${store.url}"`)) throw new Error(`site: missing ${channel} link`);
  }
}

export function marketplaceVersion(html) {
  // Read the listing's current-version field, never its README or version history.
  const values = [...html.matchAll(/"VersionValue"\s*:\s*"([^"]+)"/g)].map(match => match[1]);
  if (values.length !== 1) throw new Error('Marketplace: missing or ambiguous VersionValue');
  return values[0];
}

function checkRecords(product, expected, site, log, live) {
  // Only a local candidate can advertise a new version alongside an older,
  // published download. Full verification always requires a stable release.
  const tag = product.distributions.find(item => item.channel === 'Git tag');
  if (!tag?.version || tag.status !== 'live') throw new Error('product.json: missing published Git tag');
  assertVersion('product.json release URL', tag.url, `${product.repository}/releases/tag/v${tag.version}`);
  checkSite(site, expected, product, live ? expected : tag.version);
  const rows = log.split('## Historical entries')[0].split('\n');
  const row = channel => rows.find(line => line.startsWith(`| ${channel} |`))?.split('|');
  const readVersion = channel => row(channel)?.[2]?.trim();
  assertVersion('distribution log Package', readVersion('Package'), expected);
  assertVersion('distribution log GitHub Release', readVersion('GitHub Release'), tag.version);
  if (!live) return;
  if (row('Package')?.[3]?.trim() !== 'Released') throw new Error('distribution log: package is not released');
  for (const channel of ['Product website', 'Git tag', 'Open VSX', 'Visual Studio Marketplace']) {
    const record = product.distributions.find(item => item.channel === channel);
    assertVersion(`product.json ${channel}`, record?.version, expected);
    if (record.status !== 'live') throw new Error(`${channel}: distribution record is not live`);
  }
  for (const channel of ['Product website', 'Open VSX', 'VS Code Marketplace']) {
    assertVersion(`distribution log ${channel}`, readVersion(channel), expected);
  }
}

export async function verifyDistribution({
  live = true, extensionOnly = false, fetcher = fetch, records, site, log,
} = {}) {
  const pkg = JSON.parse(read('package.json'));
  const product = records ?? JSON.parse(read('product.json'));
  const expected = pkg.version;
  if (extensionOnly && !live) throw new Error('Extension publication requires live registry checks');
  // Registry validation and website deployment can finish at different times.
  // Check the public extension directly before updating any distribution records.
  if (!extensionOnly) {
    checkRecords(product, expected, site ?? read('docs/index.html'), log ?? read('docs/distribution-log.md'), live);
  }
  if (!live) return;
  async function get(url, json = false) {
    const requestUrl = new URL(url);
    requestUrl.searchParams.set('release', expected);
    const response = await fetcher(requestUrl.href, { signal: AbortSignal.timeout(20000), headers: { 'User-Agent': 'visualise-oklch-distribution-verifier', 'Cache-Control': 'no-cache' } });
    if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
    return json ? response.json() : response.text();
  }
  const results = await Promise.allSettled([
    (async () => {
      const release = await get(`https://api.github.com/repos/${new URL(product.repository).pathname.slice(1)}/releases/latest`, true);
      assertVersion('GitHub latest release', release.tag_name, `v${expected}`);
      if (release.draft || release.prerelease || !release.assets?.some(asset => asset.name === `${pkg.name}-${expected}.vsix` && asset.size > 0)) {
        throw new Error('GitHub release: missing public stable VSIX asset');
      }
    })(),
    (async () => {
      const store = await get(`https://open-vsx.org/api/${pkg.publisher}/${pkg.name}/latest`, true);
      assertVersion('Open VSX latest', store.version, expected);
      if (store.name !== pkg.name || store.namespace !== pkg.publisher) throw new Error('Open VSX: unexpected extension identity');
    })(),
    (async () => {
      const listing = product.distributions.find(item => item.channel === 'Visual Studio Marketplace');
      assertVersion('Marketplace public listing', marketplaceVersion(await get(listing.url)), expected);
    })(),
    extensionOnly ? undefined : get(product.canonicalUrl).then(html => checkSite(html, expected, product)),
  ]);
  const failures = results.filter(result => result.status === 'rejected');
  if (failures.length > 0) throw new AggregateError(failures.map(result => result.reason), failures.map(result => result.reason.message).join('\n'));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const live = !process.argv.includes('--local');
    const extensionOnly = process.argv.includes('--extension');
    await verifyDistribution({ live, extensionOnly });
    const scope = extensionOnly ? 'GitHub VSIX and both stores' : live ? 'local records and all public channels' : 'local records';
    console.log(`Distribution verification passed (${scope}).`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
