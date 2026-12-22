// Only the canonical HTML pages run this function. All assets stay static.
function wantsMarkdown(accept) {
  const weights = new Map();
  for (const range of accept.split(',')) {
    const type = range.split(';')[0].trim().toLowerCase();
    const q = /;\s*q\s*=\s*([^;]*)/i.exec(range)?.[1].trim();
    if (q !== undefined && !/^(?:0(?:\.\d{0,3})?|1(?:\.0{0,3})?)$/.test(q)) continue;
    weights.set(type, Math.max(weights.get(type) ?? 0, Number(q ?? 1)));
  }
  const html = weights.get('text/html') ?? weights.get('text/*') ?? weights.get('*/*') ?? 0;
  const markdown = weights.get('text/markdown') ?? 0;
  return markdown > 0 && markdown >= html;
}

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    const alternate = path === '/' ? '/llms.txt'
      : ['/extension/', '/oklch-to-hex/', '/tailwind-palette/'].includes(path) ? path + 'guide.md' : null;
    if (!alternate || !['GET', 'HEAD'].includes(request.method)) return env.ASSETS.fetch(request);
    const markdown = wantsMarkdown(request.headers.get('Accept') || '');
    const asset = markdown ? new Request(new URL(alternate, request.url), request) : request;
    const response = await env.ASSETS.fetch(asset);
    const headers = new Headers(response.headers);
    headers.append('Vary', 'Accept');
    headers.set('Link', [
      '<' + alternate + '>; rel="alternate"; type="text/markdown"',
      '</.well-known/api-catalog>; rel="api-catalog"; type="application/linkset+json"',
      '</.well-known/ai-catalog.json>; rel="ai-catalog"',
      '</openapi.json>; rel="service-desc"',
      '</extension/>; rel="help"',
    ].join(', '));
    if (markdown && (response.ok || response.status === 304)) {
      headers.set('Content-Type', 'text/markdown; charset=utf-8');
      headers.set('Content-Location', alternate);
      headers.append('Link', '<https://visualise-oklch.shreyam1008.com.np' + path + '>; rel="canonical"');
    }
    return new Response(response.body, { status: response.status, headers });
  },
};
