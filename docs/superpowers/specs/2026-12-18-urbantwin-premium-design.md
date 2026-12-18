# UrbanTwin 4: audit, speed, signature intro and design system

18 December 2026. Brief: "URBANTWIN — complete engineering, performance & premium redesign" (pasted by the owner). The owner asked for decisions to be taken without approval rounds, so the approaches below are the executor's calls.

## Audit (measured, Chromium with software 3D in a container)

What the app is: vanilla JS + three.js, a single built `index.html` (three.js subset + app), city data in `data/`. There is no React, no map library and no timeline. The map is a custom three.js 3D city with chunked level of detail and a render-on-demand loop. The "timeline" of the brief maps to the presentation mode ("Показ") with its progress bar.

| Probe | Result |
|---|---|
| CPU profile, Oskemen boot | 5.3 s wall, of which 80 % is native work in the software GPU (`(program)`); app and three.js JavaScript take about 0.5 s in total, in short tasks |
| CPU profile, 45 UI interactions (layer, tab, district) | about 250 ms of JavaScript in total, 2–5 ms per interaction; `renderPanel` ~2 ms |
| Long tasks while Almaty loads, JS only (`test/e2e/test_load.py`) | ≤ 120 ms (passes) |
| Memory, Oskemen ↔ Astana × 3 | JS heap 48.9 → 49.7 MB, geometries back to 34 each time, textures stay at 8, DOM 238 nodes |
| Listeners and observers | bound once; per-render handlers live on elements that are replaced; no growth |
| CSS | no `backdrop-filter`, no large blurs; layout properties animated in 9 places (loading bars, tab underline, lens pill, map buttons' `bottom`) |
| Download, Almaty | city JSON 4.48 MB gzip, terrain PNG 1.33 MB, satellite PNG 0.84 MB, page 268 KB gzip |
| Page | the 15.9 KB logo PNG is embedded 4 times as base64: ~45 KB of the 268 KB gzip page |

Software rendering makes frame times in this container meaningless for real GPUs. The real-GPU budget is guarded by `test/e2e/test_budget.py` (triangles and draw calls per view) and was tuned in UrbanTwin 3.

### Bottlenecks worth fixing
1. **Logo embedded 4× as PNG.** Replace with one inline SVG symbol: about −45 KB gzip per first visit, sharp at any pixel ratio.
2. **Rasters.** WebP lossless is 26 % smaller for terrain and 22 % for satellite, with identical pixels. Serve WebP and fall back to PNG.
3. **Layout-property animations.** Move bars to `transform: scaleX` and the map buttons to `translateY`.
4. **Intro on the main thread.** The logo draw uses `stroke-dashoffset`, which runs on the main thread while the app script compiles and the city decodes. The new intro uses only compositor animations.

### Measured and left as is
- Binary packing of the city JSON saves 13 % gzip (Almaty 4.48 → 3.91 MB). It needs a new file format, a pipeline step and a decoder, which is too much risk for the gain in this round.
- Minifying the app code would save about 30 KB gzip but makes the shipped code unreadable for anyone editing the built page (the Claude artifact). Not done.
- Virtualization, memoization and workers: the tables have at most 12 rows, and the UI costs 2–5 ms per interaction. Nothing to win.

## Signature intro

- The logo appears as two halves (cyan "U", green "T") that slide together along the isometric axis and lock (transform + opacity, 0–520 ms).
- At T0 = 420 ms, 18 lines leave the logo's outer vertices **at the same moment**. They are the same origins as the current stripes, so each line continues an edge of the logo.
- Each line is a "snake":
  - a head and a tapering tail move along an individually designed smooth curve;
  - the heading starts along the logo edge and swings in a damped wave with per-line amplitude, wavelength and phase, all deterministic and set by index, so the curves are controlled, not random;
  - each line bends gently toward its target edge.
- All lines reach the screen edge together, leave the viewport completely and fade out on the way. Each moves on a custom `cubic-bezier(.33,.0,.15,1)` progress curve: smooth acceleration, a clear travel phase and a gentle settle.
- Total length is about 2.4 s.
- Rendering: each snake is a chain of short rounded capsules. Each capsule has its own Web Animations keyframes of `transform` (translate + rotate along the tangent) and `opacity`, sampled from the curve. Everything runs on the compositor, so the lines stay smooth while the main thread compiles scripts and decodes the city. There is no JS loop, and the overlay and its nodes are removed when the intro ends.
- Viewport size sets the curves at start. `prefers-reduced-motion`: the logo appears without movement and there are no lines.

## Design system

Tokens in `:root`, used by every component:
- **Colour:** surfaces (`--bg`, `--paper`, `--sunken`, `--raised`), ink (`--ink`, `--ink2`, `--ink3`), hairlines (`--rule`, `--line`), accent (`--acc`, `--acc2`, `--accs`), brand (`--b1`, `--b2`), status (`--good`, `--warn`, `--bad` with soft tints).
- **Type scale:** 11 / 12 / 13 / 14 / 15 / 17 / 22 / 30 px; micro-labels in uppercase with letter-spacing for section heads; tabular numerals for every number.
- **Spacing:** 4-px scale (`--s1` … `--s8`).
- **Radii:** 8 / 12 / 16 / 22.
- **Elevation:** `--e1` (controls), `--e2` (panels), `--e3` (menus and dialogs). Each is a hairline ring plus a soft two-layer shadow.
- **Motion:** `--fast` 140 ms, `--mid` 240 ms, `--slow` 420 ms; easings `--out` (decelerate) and `--io`.
- **States:** hover, pressed (scale .97), `:focus-visible` ring (2 px accent + 2 px paper), disabled.

## Interface changes
- **Surfaces:** a hairline ring plus a softer layered shadow, instead of a single heavy shadow.
- **Top bar:** one height (42), aligned icons, a clear pressed state, focus rings.
- **Panel:**
  - section heads become uppercase micro-labels;
  - the district hero shows the ring, name, rank and a one-line verdict;
  - metric rows are aligned on a grid, with numbers right-aligned in tabular figures.
- **Ranking:**
  - the sort direction arrow is always shown on the active column, and other columns show it on hover;
  - the active column is tinted;
  - hovering a row highlights the district on the map;
  - the selected district's row is marked.
- **Lens bar:** a clearer active pill and a legend with end labels; on tablets it shows labels.
- **Map:** the hover outline and tooltip follow the same tokens; the selected district keeps the accent outline.
- **Tablet (760–1099 px):** a narrower panel (344 px) and a lens bar that keeps text labels by wrapping the legend above.

## Responsive targets
1920×1080, 1366×768, 768×1024 (touch), 390×844 (touch), 360×800 (touch):
- no sideways scroll;
- no overlap between the top bar, panel, lens bar and map buttons;
- touch targets ≥ 40 px.

## Non-goals
- No dark theme.
- No change to data, formulas or the 3D look of the city.
- No new libraries.
- No changes to the Claude artifact in this round.
