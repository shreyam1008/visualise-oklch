# Tailwind CSS v4 palette generator

[Open the generator](https://visualise-oklch.shreyam1008.com.np/tailwind-palette/). Enter an opaque HEX or OKLCH color and a lowercase palette name. The original literal stays at 500. Five lighter and five darker OKLCH shades share its hue. Chroma is reduced where necessary to fit the generated shades into sRGB.

Choose a background and text shade. The preview uses sRGB fallbacks. For normal text look for at least 4.5:1, or 3:1 for large text. If the pair falls short, try the suggested text shade when one is available. Check each interaction state separately.

Paste the copied `@theme` after `@import "tailwindcss";` in the main stylesheet. For an iris palette, try `<button class="bg-iris-700 text-iris-50">Save changes</button>`. See [Tailwind colors](https://tailwindcss.com/docs/colors).

[Convert OKLCH to HEX](https://visualise-oklch.shreyam1008.com.np/oklch-to-hex/) or [edit a palette in VS Code](https://visualise-oklch.shreyam1008.com.np/extension/) with `shreyam1008.visualise-oklch`.
