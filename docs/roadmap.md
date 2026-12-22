# Visualise OKLCH roadmap

**Next** · Preview contrast before applying a color edit.

**Then** · Check paired CSS variables in light and dark themes.

**Later** · Preview a suggested shade and undo the change in one step.

## What will this color edit break?

Try this in the [Tailwind palette tool](https://visualise-oklch.shreyam1008.com.np/tailwind-palette/). Leave the text at iris 50. Set the background to 500, then 400. The button gets a little brighter. Its contrast falls from 4.92:1 to 3.44:1, below the [4.5:1 threshold for normal text](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html). The tool shows ratios rounded down to two decimal places.

In a stylesheet, the two colors might be hundreds of lines apart. **The next experiment is to catch that change in VS Code before you apply it.**

## Why start here?

[DesignEng](https://www.designeng.tools/tools/oklch-palette-generator) and [PasteZap](https://pastezap.com/tools/tailwind-shade-generator/) already generate scales. [OKLCH Color Picker](https://marketplace.visualstudio.com/items?itemName=noahcousins.oklch-picker) and [OKLCH Shade](https://marketplace.visualstudio.com/items?itemName=0disoft.oklch-shade) give developers ways to see colors in their editor. Visualise OKLCH already edits multiple colors at once. That gives us a natural place to show the consequences of an edit across existing tokens.

This is a product hypothesis. The steps below are proposals, with no promised release date.

## What to build next

1. **Check two selected colors.** Start with a command for two opaque literals. Show the ratio for the current and proposed values in the picker. Let the developer confirm which is text and which is the surface. Include an sRGB fallback preview when chroma changes. If transparency needs a backdrop, ask for it or mark the comparison unresolved.
2. **Check a theme in one file.** Allow a pair such as `--primary` and `--primary-foreground` to be checked in both `:root` and `.dark`. Resolve simple local `var()` chains. Show the declarations and flag cycles, ambiguous overrides and missing values. A token name alone cannot establish what a browser will draw.
3. **Preview a repair.** Offer the nearest passing shade from the existing scale. Keep the original brand token intact. Show the exact diff, apply only on confirmation and support one undo. Check that cancelling or changing the document mid-preview leaves the file untouched.

Try step one against three real workflows before expanding scope. Can a developer catch a failing button, keep a passing pair unchanged and understand an unresolved translucent pair? [Share a small reproducible example](https://github.com/shreyam1008/visualise-oklch/issues) with invented token names and colors.

## How people find the tools

| Search task | What a visitor can finish today | What to learn |
| --- | --- | --- |
| [OKLCH to HEX](https://visualise-oklch.shreyam1008.com.np/oklch-to-hex/) | Copy a whole block of variables with opacity and see which colors lost chroma. | Do people also need a ready-made CSS fallback block? |
| [Tailwind v4 palette](https://visualise-oklch.shreyam1008.com.np/tailwind-palette/) | Preserve the brand color, check a button and paste its classes and theme. | Do developers need to check an existing theme they already have? |
| [VS Code OKLCH picker](https://visualise-oklch.shreyam1008.com.np/extension/) | Try a linked hue edit, install the extension and reproduce it in CSS. | Where do swatches or multi-cursor edits go wrong? |

After 28 days, check each canonical URL in Search Console. Compare impressions, clicks and the actual queries with the task each page solves. Review installation questions and examples from issues alongside those numbers. Expand a guide when a recurring problem has a working example. Keep one URL per task.

## Keep the editor light

- Run checks locally on demand. Keep palette contents private. Avoid background workspace scans, new runtime dependencies and telemetry.
- Enforce the [release budgets](../scripts/check-size.mjs) of 35 KiB for production JavaScript and 100 KiB for the VSIX. The current JavaScript build leaves about 1.2 KiB. Reuse the existing color engine and measure a prototype before adding UI.
- Repeat the [1,002-color benchmark](performance.md#published-vsix-comparison) on the same machine before and after. Measure the optional command separately. Keep typing, selection and undo tests in the release checks.
