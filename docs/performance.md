# Performance measurements

## Published VSIX comparison

The [3.0.1 download](https://github.com/shreyam1008/visualise-oklch/releases/tag/v3.0.1) is **91.3% smaller** than [2.1.1](https://github.com/shreyam1008/visualise-oklch/releases/tag/v2.1.1). Editing one color and requesting the updated colors in a 1,002-color document took **51.5% less time** at the median.

| VS Code 1.151.1 | 2.1.1 | 3.0.1 |
| --- | ---: | ---: |
| VSIX download | 1,073,957 bytes | 93,081 bytes |
| Edit and query, median | 8.55 ms | 4.14 ms |
| Edit and query, p95 | 10.87 ms | 7.82 ms |
| Initial color query | 94.65 ms | 87.96 ms |
| First hover | 13.00 ms | 11.94 ms |
| Reveal last color in split editor | 18.57 ms | 20.71 ms |

On 22 December 2026 we installed the two published GitHub VSIX files in fresh profiles on the same Ubuntu machine used below. We ran ten pairs, reversing the order each time. All 20 launches passed the [editor checks](../tests/editor/host.cjs). Each measured 20 edits after four warmups. The table reports medians across launches, including the median of each launch’s p95. Percentages use unrounded measurements.

The edit test times the editor change and color query, including communication with VS Code. It ends before painting. Revealing the last color in a split editor took longer in this run. Both versions logged file watcher limits on the test machine. The test edited in-memory documents and did not rely on file notifications.

## VS Code extension host

In the earlier v3 candidate test on 21 December 2026, editing one color and collecting the updated document colors took **55% less time on VS Code 1.96.0** and **55% less on 1.151.1** (stable at test time). All 40 launches passed the editor checks.

| Median, ms unless marked | 1.96.0 · v2.1.1 | 1.96.0 · v3 | 1.151.1 · v2.1.1 | 1.151.1 · v3 |
|---|---:|---:|---:|---:|
| Activation | 22.14 | 21.84 | 36.61 | 36.98 |
| Initial color query | 45.94 | 45.49 | 91.80 | 61.15 |
| First hover | 11.17 | 10.33 | 23.59 | 18.68 |
| Edit and query, median | 11.31 | 5.14 | 9.21 | 4.13 |
| Edit and query, p95 | 17.40 | 9.51 | 13.01 | 7.74 |
| Reveal last color in split editor | 17.12 | 15.36 | 22.84 | 20.73 |
| Initial heap (MiB) | 26.00 | 26.00 | 36.00 | 37.00 |
| Final heap (MiB) | 58.00 | 42.00 | 66.50 | 53.50 |

Each cell summarizes ten launches with fresh profiles. The builds alternated in pairs on Ubuntu 26.04, Intel Core Ultra 7 270K Plus, under Xvfb with the GPU disabled. The baseline was built from `b918adc`. The candidate ran from the installed VSIX in isolated test directories. Its extension.js SHA-256 starts with `ab03eba8f382`. The JSON fixture had 1,002 colors and 260,000 padding characters. Each launch measured 20 edits after four warmups. The p95 row summarizes per-launch p95s. Timings include editor communication.

**Measurement limits.** Activation and hover varied across runs. VS Code queries all hover providers, so these timings cannot isolate the extension's contribution. The split-editor measurement ends at the visible-range event. Heap figures are snapshots of the full extension host before activation and after the split-editor and fallback tests. Garbage collection was uncontrolled. These figures cannot establish retained memory or rule out leaks.

### Reproduce the host checks

Run from the project root with Node.js, Bun and a graphical session. On headless Linux, prefix the second command with `xvfb-run -a`.

```sh
bun install --frozen-lockfile
bun run test:editor 1.96.0 1.151.1
```

The [runner](../scripts/test-editor.mjs) downloads the requested editors and isolates each profile. Repeat ten times per build and compare the JSON lines marked `OKLCH editor checks passed`. The [host test](../tests/editor/host.cjs) checks native colors, stale hover rejection, split editors, fallback refresh, picker opening and undo. On v3 it also checks exact blue and red after multi-selection conversion and restores both in one undo. It reports first hover only. These checks do not measure painted frames or exercise the webview Apply button.

## Color detection and precision

The [benchmark](../scripts/benchmark.ts) runs in Node.js 26.15.0 on the same machine. For each build and case, it discards five warmups and times 31 calls. Results below are the median of five per-process medians and five per-process p95s in alternating order. The baseline used the same harness with the functions from `b918adc`. These measurements exclude editor calls, painting and file access.

| Workload | 2.1.1 median ms | 3.0 median ms | 2.1.1 p95 ms | 3.0 p95 ms |
| --- | ---: | ---: | ---: | ---: |
| 500 repeated colors | 0.053 | 0.043 | 0.241 | 0.201 |
| 500 distinct colors | 0.585 | 0.293 | 0.964 | 0.430 |
| 500 distinct colors at C 0.35 | 1.076 | 0.394 | 1.936 | 0.603 |
| 10,000 repeated colors | 0.603 | 0.438 | 1.125 | 0.714 |
| 10,000 distinct colors | 8.258 | 3.825 | 9.115 | 5.061 |
| 10,000 distinct colors at C 0.35 | 23.716 | 5.853 | 25.997 | 7.092 |
| 4,000 unfinished functions | 54.670 | 0.111 | 55.027 | 0.128 |

Run `bun run benchmark`. The repeated case checks whether the scanner can reuse a balanced literal and its cached color. The unfinished case exercises error recovery without rescanning the entire remaining file for every opening parenthesis.

The [fidelity test](../tests/fidelity.test.ts) takes every fifth RGB byte from 0 through 255 independently in each channel. Across 140,608 opaque colors, all six formatted values re-entered with the same RGB bytes. The old OKLCH output changed 412 colors on that grid. A separate check of 135,630 lightness and hue pairs, with extra samples near blue, found no out-of-gamut fitted values or byte changes when re-reading fitted colors. The [alpha tests](../tests/siteColor.test.ts) cover every half-byte threshold. These samples cannot establish exact round trips for every CSS input.

## Picker map

For the 180 × 120 editor map, median CPU time to fill the pixel buffer fell from 2.51 ms to 0.70 ms. The p95 fell from 2.58 ms to 0.72 ms. The comparison used the v2.1.1 `drawPlane` loop and the new `paintPlane` function in Node, alternating each hue for 100 measured draws after ten warmups. It excludes canvas upload, compositing and the rest of the webview.

The map uses a lookup table for display shading. In a separate comparison at 5° hue intervals, 192,858 of 6,220,800 RGBA channel bytes differed by one level, with no larger differences. The [raster test](../tests/gamutWorker.test.ts) checks this bound on representative hues including blue. Numeric conversions, gamut classification and exported colors bypass this lookup table.

## Page load

Three fresh local Lighthouse 13.9.1 runs per device profile used the default mobile preset and the desktop preset in headless Chrome. Both versions were served over loopback without compression. The refreshed 3.0 homepage was measured on 22 December 2026. It uses a locally hosted Sora heading font and an interactive CSS preview. Shared colors still open directly at the converter. Values below are medians. All six v3 runs scored 100 in performance, accessibility, best practices and SEO.

| Main converter | 2.1.1 mobile | 3.0 mobile | 2.1.1 desktop | 3.0 desktop |
|---|---:|---:|---:|---:|
| Performance | 90 | 100 | 100 | 100 |
| Accessibility | 100 | 100 | 97 | 100 |
| Largest contentful paint | 1.61 s | 1.05 s | 0.50 s | 0.28 s |
| Total blocking time | 31.5 ms | 0 ms | 0 ms | 0 ms |
| Cumulative layout shift | 0.1884 | 0 | 0.0582 | 0.0002 |
| Transferred bytes | 194,725 | 111,371 | 194,725 | 111,371 |

The earlier converter-first candidate transferred 117,802 bytes. Shorter page content and a minified script reduced that by 5.5% while restoring the color background and editor preview. Median largest contentful paint was unchanged to two decimal places.

Build with `bun run build:site` and serve `site-dist/` on loopback. Run Lighthouse on the root URL once with default options and once with `--preset=desktop`. Repeat for each trial. These are lab scores. Real users' loading times and interactions depend on the device, network, browser and hosting. The browser check also covered copying, invalid drafts, keyboard input, link restoration, P3 mode, scale export, gallery navigation and the picker demo.

The standalone demo and error page each scored 100 in performance, accessibility and best practices on desktop and mobile. Both intentionally use `noindex`. SEO scored 54 for the demo and 66 for the error template. The demo's restricted content security policy also prevented Lighthouse from fetching robots.txt from that page. The root audit could fetch it.

### Live homepage · 22 December 2026

A Lighthouse 13.9.1 run against the deployed 3.0.1 homepage on each preset scored 100 for performance, accessibility and SEO, and 81 for best practices. Largest contentful paint was 0.9 s on mobile and 0.3 s on desktop. Both recorded 0 ms total blocking time and zero layout shift. These single lab runs do not measure real visitor sessions.

Lighthouse attributed the best practices deduction to deprecated browser APIs in Cloudflare’s injected challenge script at `/cdn-cgi/challenge-platform/scripts/jsd/main.js`. The same site served locally scored 100 for best practices. The production picker was also checked interactively. Changing the hue to 205° and opening the converter preserved all four OKLCH channels.

## Package

The [2.1.1 VSIX](https://github.com/shreyam1008/visualise-oklch/releases/tag/v2.1.1) was 1,073,957 bytes. The 3.0.1 package includes the changelog and is 93,081 bytes, down 91.3%. The README loads its two screenshots from a pinned repository revision, so viewing those screenshots requires network access. Color processing works offline. Combined production JavaScript grew from 32,732 to 34,619 bytes. CI checks a 35 KiB JavaScript limit and a 100 KiB VSIX limit. These budgets cover the emitted bundles and compressed package respectively.
