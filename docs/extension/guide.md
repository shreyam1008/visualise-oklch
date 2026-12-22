# Visualise OKLCH for VS Code

[Illustrated guide](https://visualise-oklch.shreyam1008.com.np/extension/) · [Color converter](https://visualise-oklch.shreyam1008.com.np/#playground)

Install the free extension by Shreyam Adhikari. Its ID is `shreyam1008.visualise-oklch`.

- VS Code 1.96 or later: [Visual Studio Marketplace](https://marketplace.visualstudio.com/items?itemName=shreyam1008.visualise-oklch) or run `code --install-extension shreyam1008.visualise-oklch`.
- VSCodium and compatible editors: [Open VSX](https://open-vsx.org/extension/shreyam1008/visualise-oklch).
- Offline: download the VSIX from [GitHub Releases](https://github.com/shreyam1008/visualise-oklch/releases/latest) and use **Extensions: Install from VSIX…**. Check Auto Update after manual installation.

## Edit two CSS colors together

```css
:root {
  --orchid: oklch(73% 0.21 320);
  --tint: oklch(90% 0.04 320 / 80%);
}
```

Put a cursor inside each color, run **Visualise OKLCH: Edit Color in OKLCH**, change hue to 205° and choose **Apply color**. Both hues change. Lightness, chroma and opacity stay intact. Undo once to restore the pair. For one color, hover and choose **Open OKLCH picker**. If swatches are missing, check `visualiseOklch.enabled` and use a literal color.

Under **Color scale and CSS tokens**, choose **Tailwind v4** to copy 11 shades from 50 to 950. Check contrast against the actual background.
