---
name: visualise-oklch
description: Convert a literal CSS color, check its sRGB fallback, or help a developer install the Visualise OKLCH editor extension.
---

# Visualise OKLCH

Use the [converter](https://visualise-oklch.shreyam1008.com.np/#playground) for one numeric CSS color at a time. In browsers with WebMCP, call `convert_css_color` with a `color` string such as `#ff6347`. Otherwise paste the literal in its matching input and read the linked fields. Color calculations run in the browser.

- Keep OKLCH or Oklab for the original wide-gamut value. If `inSrgb` is false, label HEX, RGB, HSL and HWB as chroma-reduced fallbacks. Preserve alpha.
- For a contrast check, set the actual background in the converter. Lightness alone does not give a contrast ratio.
- For a palette, use the 11-step scale. Choose CSS variables or Tailwind v4 tokens as requested.
- For installation, read the [extension metadata](https://visualise-oklch.shreyam1008.com.np/extension.json) and [editor guide](https://visualise-oklch.shreyam1008.com.np/extension/). Use Visual Studio Marketplace for VS Code, Open VSX for VSCodium, and a GitHub VSIX for offline use.
