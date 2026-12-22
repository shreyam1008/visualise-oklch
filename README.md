# Visualise OKLCH

Preview `oklch(...)` colors inline in VS Code. Edit a single color or change one channel across a palette while keeping the other channels, units and spacing.

[VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=shreyam1008.visualise-oklch) · [Open VSX](https://open-vsx.org/extension/shreyam1008/visualise-oklch) · [Download VSIX](https://github.com/shreyam1008/visualise-oklch/releases/latest) · [Browser converter](https://visualise-oklch.shreyam1008.com.np/)

## Install or update

In VS Code, open **Extensions**, search for `@id:shreyam1008.visualise-oklch` and choose **Install** or **Update**. If you already have the extension, your settings carry over.

For offline installation, download the `.vsix` from [GitHub Releases](https://github.com/shreyam1008/visualise-oklch/releases). Run **Extensions: Install from VSIX…** in the Command Palette and select the file. VS Code [disables automatic updates](https://code.visualstudio.com/docs/configure/extensions/extension-marketplace#_install-from-a-vsix) by default for extensions installed this way. You can enable **Auto Update** on the extension page.

## Editing colors

Try this in a CSS file or open the [24-color palette](examples/palette.json).

```css
:root {
  --brand: oklch(62% 0.20 260);
  --tint: oklch(90% 0.04 260 / 80%);
}
```

1. Hover an OKLCH literal and choose **Open OKLCH picker**. You can also place the cursor inside the literal and run **Visualise OKLCH: Edit Color in OKLCH** from the context menu or Command Palette.
2. Compare **Original** and **Edited** while adjusting lightness, chroma, hue or alpha with the sliders, numeric fields or color plane. Previewing and closing leave the file unchanged.
3. Choose **Apply color**. Each Apply creates a single undo step in the text editor. If the document changed in the meantime, reopen the picker. Save the file as usual.

**Change both hues.** Put one cursor in each example color and run **Edit Color in OKLCH**. The first cursor supplies the preview. Set hue to 210 and apply. Both colors now use 210°, keeping their different lightness, chroma and opacity. Only channels that differ from the first color's starting values are set across the selection. Duplicate cursors in one color count once. A hover action always targets just the hovered color.

**Convert existing CSS.** Select a complete literal or place the cursor inside it and run **Visualise OKLCH: Convert to OKLCH**. This writes directly to the document in one undoable edit. Mix HEX (including alpha), RGB, HSL, HWB and Oklab across cursors. An existing OKLCH literal stays as written. If any cursor has no supported color, the batch is skipped.

## Picker tools

- **Map** switches the striped boundary between sRGB and Display P3. The plane uses sRGB shading. Preview swatches depend on the available display gamut. **Fit to sRGB** reduces chroma at the current lightness and hue. Type chroma above 0.4 in the number field when needed.
- **Contrast** compares the sRGB fallback against an opaque background you choose. The calculation includes foreground alpha. The AA labels use 4.5 to 1 for normal text and 3 to 1 for large text. Check the actual background and typography in your design.
- **Color scale and CSS tokens** creates 11 shades from 50 to 950 in equal OKLCH lightness steps. Shades keep hue and alpha and reduce chroma as needed for sRGB. Choose **CSS variables** for a `:root` block or **Tailwind v4** for `@theme`, then **Copy scale**. Paste the `--color-brand-*` tokens into your stylesheet.
- **Favorites and history** keeps up to 12 saved colors in VS Code workspace storage. Recent colors are off by default. Enable history to remember up to 12 applied colors in this workspace. Switching it off clears recent colors. **Clear favorites** removes the separately saved list.

## Browser converter

Choose a swatch in the live CSS preview, or [jump to the converter](https://visualise-oklch.shreyam1008.com.np/#playground). Paste a numeric CSS color in any of the six fields and use the adjacent button to copy the result. Press Escape to restore an incomplete edit. **Share color** puts the current OKLCH coordinates and opacity in the link. The map, contrast and token tools use the same color calculations as the editor. The standalone picker demo can send an edited color to the converter. Its favorites and recent colors last until reload.

## Inline previews

When native color decorators are enabled, the extension uses VS Code's color provider so you only see one swatch from this extension. Hover or click it for the native color picker. The first presentation is OKLCH, with HEX, RGB and HSL alternatives. Opening the picker or editing alpha alone preserves the source OKLCH channels. Changing RGB uses the native picker's sRGB value. Use the custom editor for independent OKLCH controls.

The screenshots below show inline previews in 2.1.1 and the original picker in 2.1.0. They load from the repository and stay outside the VSIX.

![Inline swatches and Open OKLCH picker action](https://raw.githubusercontent.com/shreyam1008/visualise-oklch/b918adc01ccbd333611099bdbf4afd5cab584534/images/inline-colors.png)

![The custom OKLCH picker beside a JSON palette](https://raw.githubusercontent.com/shreyam1008/visualise-oklch/b918adc01ccbd333611099bdbf4afd5cab584534/images/oklch-picker.png)

## Compatibility and limits

The extension uses the VS Code 1.96+ desktop API with **zero runtime dependencies**. It can also run in compatible Open VSX editors such as VSCodium, Cursor and Windsurf. Inline previews support stylesheets, JavaScript and TypeScript including JSX and TSX, HTML, JSON and JSONC, Markdown and MDX, Vue, Svelte, Astro and PHP.

For literal OKLCH, lightness uses 0–1 or 0–100%. Chroma accepts numbers and percentages, with 100% equal to 0.4. Hue accepts degrees, radians, gradians and turns. Edits preserve untouched `none` components. The extension reads source text without evaluating variables, `calc()` or relative colors. Inline swatches use an sRGB approximation that reduces chroma as needed.

See [CSS Color 4](https://www.w3.org/TR/css-color-4/#specifying-oklab-oklch) and the [VS Code color API](https://code.visualstudio.com/api/references/vscode-api#DocumentColorProvider).

## Settings

`visualiseOklch.enabled` controls previews, hover actions, editing and conversion. With native decorators enabled, the provider returns document-wide results. It reuses unaffected lines when safe and rescans after structural edits or ambiguous multiline input.

When `editor.colorDecorators` is off, the fallback uses these settings.

| Setting | Default | Effect |
| --- | ---: | --- |
| `visualiseOklch.fullScanMaxChars` | 250000 | Above this size, scan visible ranges plus padding when available. |
| `visualiseOklch.linePadding` | 40 | Extra lines before and after each visible range. |
| `visualiseOklch.maxVisibleMatches` | 500 | Maximum valid swatches per editor update. |
| `visualiseOklch.updateDelayMs` | 120 | Delay after typing, in milliseconds. |

Run **Visualise OKLCH: Refresh Previews** to request a fallback update.

## Development

Use the versions in [`.bun-version`](.bun-version) and [`.nvmrc`](.nvmrc). Build and verify locally before packaging.

```sh
bun install --frozen-lockfile
bun run verify:local
bun run build:site
bun run package
bun run check:size visualise-oklch-3.0.0.vsix
```

Choose **Extensions: Install from VSIX…** in a test profile and select the generated package. The package works in both VS Code and Open VSX-compatible editors.

| Command | Coverage |
| --- | --- |
| `bun run verify:local` | Local version checks, lint, both TypeScript checks, tests and production bundles. |
| `bun run test` / `bun run coverage` | Unit and fixture tests, with optional coverage. |
| `bun run test:editor 1.96.0 stable` | Downloads and runs real VS Code hosts with isolated profiles. Linux CI uses a virtual display. |
| `bun run benchmark` | Node scanner and color detection timings with five warmups and 31 measurements per case. Compare runs on the same machine. |
| `bun run build:site` | Minifies `docs/app.js`, rebuilds the shared color tools and picker demo, then prepares `site-dist/`. Commit regenerated files in `docs/` with their sources. |
| `bun run check:size` | Checks the 35 KiB combined production JavaScript budget. Pass the VSIX path to check its 100 KiB budget too. |

See the [performance measurements](docs/performance.md) for the baseline, test fixtures and results.

## Versioning and releases

1. Use Changesets for future version changes. Keep the package version, current [distribution log](docs/distribution-log.md) package row and website `softwareVersion` aligned. While preparing a candidate, label it `vX.Y.Z release candidate` in the site and keep the download URL pointed at the last public release.
2. Before tagging, finalize the changelog and verify the package and editor checks. A published stable GitHub release with a matching tag triggers [Publish Extension](.github/workflows/publish.yml). A tag alone does not publish. A manual workflow run builds an artifact only.
3. Confirm the GitHub release includes the versioned VSIX. Update the Git tag URL and version in [product.json](product.json), the Package and GitHub Release rows in the log and the website download URL together. Mark the package as `Released`. Change the visible site label to `vX.Y.Z release`.
4. Store publishing depends on the corresponding registry credentials. Check each public listing and the deployed website before updating its version, verification date and log entry. See [PUBLISHING.md](PUBLISHING.md) for the workflow and rollback.
5. Run `bun run verify` after publication. It requires a stable GitHub release with its VSIX, matching Open VSX and Marketplace listings, the live site and the local records. A candidate with older public downloads will fail this check by design.

## Credit

Built and maintained by [Shreyam Adhikari](https://shreyam1008.com.np) ([shreyam1008](https://github.com/shreyam1008)). Original idea by [SwiftlyDaniel/oklch-color-visualiser](https://github.com/SwiftlyDaniel/oklch-color-visualiser).

## License

[Apache 2.0](LICENSE).
