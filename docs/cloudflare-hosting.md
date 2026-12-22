# Website hosting

Cloudflare Pages project: `visualise-oklch`.

- GitHub source: `shreyam1008/visualise-oklch`, production branch `main`.
- Build command: `node scripts/prepare-pages.mjs`; output: `site-dist`; repository root.
- `SKIP_DEPENDENCY_INSTALL=true`: the build needs only Node's standard library. It generates the public release JSON from product.json and hashes the published agent skill.
- Canonical public URL remains https://visualise-oklch.shreyam1008.com.np/ .
- Pages runs `_worker.js` on `/`, `/extension/`, `/oklch-to-hex/` and `/tailwind-palette/` via `_routes.json`. It returns Markdown on explicit request and otherwise serves the HTML asset. Both responses vary on Accept. Additional requests on these paths count toward the Pages Functions allowance. Images, scripts and discovery files are static.
- Check all four paths with `curl -i -H 'Accept: text/markdown' URL` and a normal browser request after changes. Verify that `/.well-known/api-catalog`, `/extension.json`, and `/.well-known/agent-skills/index.json` resolve on the deployed domain.
- `404.html` preserves real missing-page responses instead of Cloudflare's default SPA fallback.
- Production builds watch `docs/*` and `scripts/prepare-pages.mjs` (the legacy `screenshot.png` has been removed). Images now live under `images/`, copied by the build; edit docs when refreshing them to trigger the configured build.
- GitHub Pages hosting and its deployment workflow were disabled on 9 September 2026. Extension releases and marketplace publishing are unchanged.

Before changing the custom domain, verify the Pages build, color controls, picker demo, images, canonical metadata, robots and sitemap. Migration status and DNS rollback are tracked in `shreyam1008/buggy` under `docs/projects/`.

Rollback now requires re-enabling and successfully deploying GitHub Pages before
restoring its DNS target; changing DNS alone is not sufficient. Retiring GitHub
Pages also retires the old github.io-hosted URLs and redirects.
