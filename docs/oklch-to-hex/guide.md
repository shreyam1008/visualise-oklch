# OKLCH to HEX

[Open the batch converter](https://visualise-oklch.shreyam1008.com.np/oklch-to-hex/). Paste up to 100 literal OKLCH colors, one per line, or paste CSS custom property declarations. An optional `:root` block and variable names are preserved. Remove comments and expressions first. Copy one value or the whole result.

- `oklch(73% 0.21 320)` becomes `#e074f8`.
- `oklch(70% 0.35 145)` exceeds sRGB. Reducing chroma while holding lightness and hue fixed gives the fallback `#00bf34`.
- `oklch(62% 0.23 260 / 40%)` becomes `#317fff66`. The last two digits encode opacity rounded to the nearest byte.

Use a HEX declaration first, then OKLCH for browsers that support it. Custom properties accept arbitrary tokens, so switch those with a feature check.

```css
:root { --leaf: #00bf34; }
@supports (color: oklch(0% 0 0)) {
  :root { --leaf: oklch(70% 0.35 145); }
}
```

[Build a Tailwind palette](https://visualise-oklch.shreyam1008.com.np/tailwind-palette/) or [edit multiple colors in VS Code](https://visualise-oklch.shreyam1008.com.np/extension/) with `shreyam1008.visualise-oklch`.
