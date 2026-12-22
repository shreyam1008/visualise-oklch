# Visualise OKLCH for VS Code

[Illustrated guide](https://visualise-oklch.shreyam1008.com.np/extension/) · [Color converter](https://visualise-oklch.shreyam1008.com.np/#playground)

Install the free extension by Shreyam Adhikari. Its ID is `shreyam1008.visualise-oklch`.

- VS Code 1.96 or later: [Visual Studio Marketplace](https://marketplace.visualstudio.com/items?itemName=shreyam1008.visualise-oklch) or run `code --install-extension shreyam1008.visualise-oklch`.
- VSCodium and compatible editors: [Open VSX](https://open-vsx.org/extension/shreyam1008/visualise-oklch).
- Offline: download the VSIX from [GitHub Releases](https://github.com/shreyam1008/visualise-oklch/releases/latest) and use **Extensions: Install from VSIX…**. Check Auto Update after manual installation.

## Edit two CSS colors together

[Try the hue slider](https://visualise-oklch.shreyam1008.com.np/extension/#try) to preview both colors before opening VS Code. Reset to orchid to copy the original CSS.

```css
:root {
  --orchid: oklch(73% 0.21 320);
  --tint: oklch(90% 0.04 320 / 80%);
}
```

Put a cursor inside each color, run **Visualise OKLCH: Edit Color in OKLCH**, change hue to 205° and choose **Apply color**. Both hues change. Lightness, chroma and opacity stay intact. Undo once to restore the pair. For one color, hover and choose **Open OKLCH picker**. If swatches are missing, check `visualiseOklch.enabled` and use a literal color.

Under **Color scale and CSS tokens**, choose **Tailwind v4** to copy 11 shades from 50 to 950. Check contrast against the actual background.

To diagnose missing swatches, check `visualiseOklch.enabled` and `editor.colorDecorators` in a CSS file. Edit the literal at its declaration. A variable reference is not a literal. For HEX, place a cursor inside the color and run **Visualise OKLCH: Convert to OKLCH**.

[Convert OKLCH variables to HEX](https://visualise-oklch.shreyam1008.com.np/oklch-to-hex/) or [build a brand palette with a fixed 500](https://visualise-oklch.shreyam1008.com.np/tailwind-palette/).

## Roadmap

Proposed for the VS Code picker, in order of priority.

1. Preview contrast before applying a color edit.
2. Check paired CSS variables in light and dark themes.
3. Suggest the nearest passing shade with a preview and one-step undo.

[Design notes on GitHub](https://github.com/shreyam1008/visualise-oklch/blob/main/docs/roadmap.md)
