import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { assertVersion, checkSite, marketplaceVersion, verifyDistribution } from '../scripts/verify-distribution.mjs';

const product = JSON.parse(readFileSync(new URL('../product.json', import.meta.url), 'utf8'));
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const version = pkg.version;

// Exercise the complete post-publication path without inventing entries in the
// actual public ledger while the next extension package is still in review.
function releaseFixture(download = version) {
  const published = download === version;
  const url = `${product.repository}/releases/tag/v${download}`;
  const records = { ...product, distributions: product.distributions.map(item => ({
    ...item, status: 'live', version: download, url: item.channel === 'Git tag' ? url : item.url,
  })) };
  const links = records.distributions.map(item => `<a href="${item.url}">${item.channel}</a>`).join('');
  const site = `{"softwareVersion": "${version}"} ${links} v${version} release${published ? '' : ' candidate'}`;
  const channels = ['GitHub Release', 'Product website', 'Open VSX', 'VS Code Marketplace'];
  const log = [`| Package | ${version} | ${published ? 'Released' : 'Release candidate'} |`,
    ...channels.map(name => `| ${name} | ${download} | Live |`)].join('\n');
  return { site, records, log };
}
const published = releaseFixture();
const candidate = releaseFixture('0.0.1');

function fixtureFetch(overrides = {}) {
  return url => {
    let body;
    if (url.includes('api.github.com')) body = { tag_name: `v${version}`, assets: [{ name: `${pkg.name}-${version}.vsix`, size: 1 }], ...overrides.github };
    else if (url.includes('open-vsx.org')) body = { version, name: pkg.name, namespace: pkg.publisher, ...overrides.ovsx };
    else if (url.includes('marketplace.visualstudio.com')) body = overrides.marketplace ?? `{"VersionValue":"${version}"}`;
    else body = overrides.site ?? published.site;
    return new Response(typeof body === 'string' ? body : JSON.stringify(body));
  };
}

test('the checked-in website, package and recorded download agree', async () => {
  await verifyDistribution({ live: false });
});

test('extension checks verify the real release and both stores independently of the website', async () => {
  const options = { ...candidate, extensionOnly: true };
  const urls = [];
  await verifyDistribution({ ...options, fetcher: url => {
    urls.push(new URL(url).hostname);
    return fixtureFetch()(url);
  } });
  expect(urls.toSorted()).toEqual(['api.github.com', 'marketplace.visualstudio.com', 'open-vsx.org']);
  await expect(verifyDistribution({ ...options, live: false })).rejects.toThrow('live registry checks');
  await expect(verifyDistribution({ ...options, fetcher: fixtureFetch({
    github: { assets: [] }, ovsx: { version: '0.0.1' }, marketplace: '{"VersionValue":"0.0.1"}',
  }) })).rejects.toThrow(/VSIX asset[\s\S]*Open VSX[\s\S]*Marketplace/u);
});

test('a candidate keeps the real download link and cannot pass the publication gate', async () => {
  await verifyDistribution({ ...candidate, live: false });
  await expect(verifyDistribution({ ...candidate, fetcher: fixtureFetch() })).rejects.toThrow('site release link');
  const mislabeled = candidate.site.replace('release candidate', 'release');
  await expect(verifyDistribution({ ...candidate, site: mislabeled, live: false })).rejects.toThrow('candidate label');
  const wrongDownload = candidate.site.replace('/tag/v0.0.1', `/tag/v${version}`);
  await expect(verifyDistribution({ ...candidate, site: wrongDownload, live: false })).rejects.toThrow('release link');
});

test('an aligned public release passes only with matching public records and current log rows', async () => {
  const fixture = { ...published, fetcher: fixtureFetch() };
  await verifyDistribution(fixture);
  const log = `${published.log.replace('| Open VSX |', '| Obsolete |')}\n## Historical entries\n${published.log}`;
  await expect(verifyDistribution({ ...fixture, log })).rejects.toThrow('distribution log Open VSX');
  const pending = published.log.replace('Released', 'Release candidate');
  await expect(verifyDistribution({ ...fixture, log: pending })).rejects.toThrow('package is not released');
  const records = structuredClone(published.records);
  records.distributions.find(item => item.channel === 'Open VSX').version = '0.0.0';
  await expect(verifyDistribution({ ...fixture, records })).rejects.toThrow('product.json Open VSX');
});

for (const [source, overrides] of Object.entries({
  GitHub: { github: { tag_name: 'v0.0.0' } },
  VSIX: { github: { assets: [] } },
  prerelease: { github: { prerelease: true } },
  OpenVSX: { ovsx: { version: '0.0.0' } },
  Marketplace: { marketplace: '{"VersionValue":"0.0.0"}' },
  site: { site: published.site.replace(`"softwareVersion": "${version}"`, '"softwareVersion": "0.0.0"') },
  candidate: { site: published.site.replace(' release', ' release candidate') },
})) {
  test(`${source} drift fails verification`, async () => {
    await expect(verifyDistribution({ ...published, fetcher: fixtureFetch(overrides) })).rejects.toThrow();
  });
}

test('missing evidence and HTTP errors fail closed', async () => {
  expect(() => assertVersion('package', undefined, version)).toThrow();
  expect(() => marketplaceVersion('<html>Install 2.1.0</html>')).toThrow();
  await expect(verifyDistribution({ ...published, fetcher: () => new Response('unavailable', { status: 503 }) })).rejects.toThrow('HTTP 503');
});

test('Marketplace version history cannot mask current version drift', () => {
  expect(marketplaceVersion('{"VersionValue":"0.0.0","Versions":[{"version":"2.1.0"}]}')).toBe('0.0.0');
});

test('site visible version, release URL and store links must agree', () => {
  const { site } = published;
  expect(() => checkSite(site.replaceAll(`/releases/tag/v${version}`, '/releases/tag/v0.0.0'), version, product)).toThrow();
  expect(() => checkSite(site.replace(`v${version} release`, 'v0.0.0 release'), version, product)).toThrow();
  expect(() => checkSite(site.replaceAll('href="https://marketplace.visualstudio.com', 'href="https://invalid.example'), version, product)).toThrow();
});
