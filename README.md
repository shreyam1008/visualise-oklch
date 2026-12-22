# Visualise OKLCH

See `oklch()` colors beside your code in VS Code. Turn orchid purple into lagoon blue, or shift the hue of a whole palette in one edit.

[VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=shreyam1008.visualise-oklch) · [Open VSX](https://open-vsx.org/extension/shreyam1008/visualise-oklch) · [Download VSIX](https://github.com/shreyam1008/visualise-oklch/releases/latest) · [Browser converter](https://visualise-oklch.shreyam1008.com.np/)

![The v3 picker changes orchid purple to cyan beside the original OKLCH palette in VS Code](https://raw.githubusercontent.com/shreyam1008/visualise-oklch/v3.0.1/images/oklch-picker.png)

**93 KB, down 91% from 2.1.1.** In our [1,002-color VS Code benchmark](docs/performance.md#published-vsix-comparison), editing one color and rechecking the palette took **4.14 ms** in 3.0.1, down from 8.55 ms.

## Install or update

[Follow the illustrated setup guide](https://visualise-oklch.shreyam1008.com.np/extension/) for VS Code, VSCodium and offline VSIX installation.

In VS Code, open **Extensions**, search for `@id:shreyam1008.visualise-oklch` and choose **Install** or **Update**. If you already have the extension, your settings carry over.

For offline installation, download the `.vsix` from [GitHub Releases](https://github.com/shreyam1008/visualise-oklch/releases). Run **Extensions: Install from VSIX…** in the Command Palette and select the file. VS Code [disables automatic updates](https://code.visualstudio.com/docs/configure/extensions/extension-marketplace#_install-from-a-vsix) by default for extensions installed this way. You can enable **Auto Update** on the extension page.

## Editing colors

Paste these two colors into a CSS file, or open the [24-color palette](examples/palette.json).

```css
:root {
  --orchid: oklch(73% 0.21 320);
  --tint: oklch(90% 0.04 320 / 80%);
}
```

**Try one color.** Hover over the color in `--orchid` and choose **Open OKLCH picker**. Move **Hue** from 320° to 205°. Compare the two swatches. Stripes on the map show colors outside the selected gamut. **Fit to sRGB** reduces chroma until the color fits.

**Try both.** Close the picker, put a cursor in each color and run **Visualise OKLCH: Edit Color in OKLCH**. Set hue to 205° and choose **Apply color**. The tint stays pale and 80% opaque. One undo brings both purples back.

The first cursor supplies the preview. Only the channels you change are applied to the other colors. A hover action always targets one color. Closing the picker without applying leaves the file alone.

**Starting with HEX?** Put a cursor in `#ff6347` and run **Visualise OKLCH: Convert to OKLCH**. You can mix HEX, RGB, HSL, HWB and Oklab across cursors. If any selection is unsupported, the whole batch stays untouched.

## Picker tools

- **Map** switches the striped boundary between sRGB and Display P3. The plane uses sRGB shading. Preview swatches depend on the available display gamut. **Fit to sRGB** reduces chroma at the current lightness and hue. Type chroma above 0.4 in the number field when needed.
- **Contrast** compares the sRGB fallback against an opaque background you choose. The calculation includes foreground alpha. The AA labels use 4.5 to 1 for normal text and 3 to 1 for large text. Check the actual background and typography in your design.
- **Color scale and CSS tokens** creates 11 shades from 50 to 950 in equal OKLCH lightness steps. Shades keep hue and alpha and reduce chroma as needed for sRGB. Choose **CSS variables** for a `:root` block or **Tailwind v4** for `@theme`, then **Copy scale**. Paste the `--color-brand-*` tokens into your stylesheet.
- **Favorites and history** keeps up to 12 saved colors in VS Code workspace storage. Recent colors are off by default. Enable history to remember up to 12 applied colors in this workspace. Switching it off clears recent colors. **Clear favorites** removes the separately saved list.

## Browser converter

- [OKLCH to HEX](https://visualise-oklch.shreyam1008.com.np/oklch-to-hex/) converts up to 100 CSS variables at once and marks the colors that lose chroma in sRGB.
- [Tailwind v4 palette generator](https://visualise-oklch.shreyam1008.com.np/tailwind-palette/) keeps your exact color at 500. Try a button, check text contrast and copy the `@theme` block.
- [VS Code color picker guide](https://visualise-oklch.shreyam1008.com.np/extension/) lets you change two hues together and copy the CSS to try in the editor.

Choose a swatch in the live CSS preview, or [jump to the converter](https://visualise-oklch.shreyam1008.com.np/#playground). Paste a numeric CSS color in any of the six fields and use the adjacent button to copy the result. Press Escape to restore an incomplete edit. **Share color** puts the current OKLCH coordinates and opacity in the link. The map, contrast and token tools use the same color calculations as the editor. The standalone picker demo can send an edited color to the converter. Its favorites and recent colors last until reload.

## Inline previews

When native color decorators are enabled, the extension uses VS Code's color provider so you only see one swatch from this extension. Hover or click it for the native color picker. The first presentation is OKLCH, with HEX, RGB and HSL alternatives. Opening the picker or editing alpha alone preserves the source OKLCH channels. Changing RGB uses the native picker's sRGB value. Use the custom editor for independent OKLCH controls.

![Inline swatches and the Open OKLCH picker action in v2.1.1](https://raw.githubusercontent.com/shreyam1008/visualise-oklch/b918adc01ccbd333611099bdbf4afd5cab584534/images/inline-colors.png)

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
bun run check:size visualise-oklch-3.0.1.vsix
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

## Roadmap

Three ideas for the VS Code picker, in order of priority.

1. Preview text contrast before and after a color edit.
2. Check the same CSS variables in light and dark themes.
3. Suggest the nearest shade that passes, with a preview and one-step undo.

[Design notes](docs/roadmap.md) · [Website roadmap](https://visualise-oklch.shreyam1008.com.np/extension/#roadmap)

## Versioning and releases

[Publishing guide](PUBLISHING.md) · [Changelog](CHANGELOG.md) · [Distribution log](docs/distribution-log.md)

Use Changesets for version changes. Keep the package version, distribution log package row and site `softwareVersion` aligned. During development, label the site preview as a release candidate and keep its download link on the last stable version.

Run `bun run verify:extension` to check GitHub and both stores after publication. Run `bun run verify` once the website and distribution records are up to date too.

## Credit

Built and maintained by [Shreyam Adhikari](https://shreyam1008.com.np) ([shreyam1008](https://github.com/shreyam1008)). Original idea by [SwiftlyDaniel/oklch-color-visualiser](https://github.com/SwiftlyDaniel/oklch-color-visualiser).

## License

[Apache 2.0](LICENSE).
