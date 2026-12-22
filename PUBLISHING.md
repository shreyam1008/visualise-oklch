# Updating Visualise OKLCH

One VSIX updates the existing extension `shreyam1008.visualise-oklch` on GitHub, Open VSX and the Visual Studio Marketplace. The website deploys separately from `main` on [Cloudflare Pages](docs/cloudflare-hosting.md). A site edit needs no extension release.

## Prepare the package

Use the Node and Bun versions in `.nvmrc` and `.bun-version`. Set a new stable version in `package.json` with Changesets. Update `CHANGELOG.md`, the listing in `README.md` and the [local release records](README.md#versioning-and-releases). Keep the actual public versions in `product.json` until each channel is verified.

Run these checks on Linux from the repository root. The release script uses Bash, Git, jq, unzip, cmp and sha256sum. It pins the listing links to the release tag and uses the commit timestamp for reproducible archives. Run it again after committing any changes.

```sh
bun install --frozen-lockfile
bun run verify:local
bun run coverage
bash scripts/package-release.sh
version=$(node -p "require('./package.json').version")
asset="visualise-oklch-$version.vsix"
```

Download the previous stable VSIX from [Releases](https://github.com/shreyam1008/visualise-oklch/releases) and compare its SHA-256 with the GitHub asset digest. Before publication, exercise an upgrade in isolated VS Code profiles. Pass the original VSIX first and the new package second.

```sh
xvfb-run -a node scripts/test-upgrade.mjs /path/to/previous.vsix "$asset" 1.96.0 stable
```

Check that the picker opens, the new commands work and saved settings survive. For an individual manual install use **Extensions: Install from VSIX…** in a test profile. VS Code [disables automatic updates by default](https://code.visualstudio.com/docs/configure/extensions/extension-marketplace#_install-from-a-vsix) for manual installs.

## Publish one stable release

1. Review the committed revision and push the release branch. Merging to `main` can deploy pending website changes. To release the extension separately, tag the reviewed branch commit directly.
2. Push a matching `vX.Y.Z` tag. Publish a stable GitHub release for that tag with user-facing notes and no attached VSIX. A tag push alone leaves the stores unchanged. A manual [Publish Extension](.github/workflows/publish.yml) run only builds an artifact. The workflow skips prereleases.
3. Check the workflow and GitHub asset digest. The workflow runs local checks, builds the package once, verifies its identity, runtime files and size, then attaches it to GitHub. It refuses to overwrite an existing asset. Verify the downloaded VSIX against the GitHub digest before a manual upload.
4. Check both stores independently. The workflow submits the same VSIX to Open VSX when `OVSX_PAT` is configured and to the Marketplace when `VSCE_PAT` is configured. An absent credential produces a warning. Keep credentials out of source, chat and logs.
5. For a manual Marketplace update, sign in to [Manage publishers](https://marketplace.visualstudio.com/manage/publishers/shreyam1008). Select **Update** on the existing **Visualise OKLCH** extension and upload the verified GitHub asset. Wait for validation. Check the [public Marketplace version](https://marketplace.visualstudio.com/items?itemName=shreyam1008.visualise-oklch) and the [Open VSX latest API](https://open-vsx.org/api/shreyam1008/visualise-oklch/latest). An accepted upload can take time to appear publicly.

For a failed store submission, use [Publish Released VSIX to Store](.github/workflows/retry-store-publish.yml) with the existing tag and the affected registry once authentication is available. It checks the published asset digest and identity and skips duplicate versions. Keep the original release asset in place.

## Record and verify

Run `bun run verify:extension` to check the stable GitHub VSIX, Open VSX and Marketplace against `package.json` while the website stays on its own schedule. This command reports every channel still waiting for the new version.

After confirming the GitHub asset, update the Git tag record in [product.json](product.json), the package and GitHub rows in the [distribution log](docs/distribution-log.md), and the site’s download link, release label and structured data (download URL, byte size and release notes) together. Keep performance claims tied to the versions measured, including in the page description. Record each store and the production website separately when verified. Run `bun run verify` once all channels are live at the new version. It checks the deployed website as well as both stores and the GitHub release.

For an extension regression, keep the last known-good VSIX available and release a new patch with the fix. Never reuse a published version or replace its archive. For website issues, revert the website change or restore the previous Cloudflare deployment independently.

The [distribution log](docs/distribution-log.md) covers earlier releases, including the 2.1.1 manual Marketplace upload and automated Open VSX submission.
