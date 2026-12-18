# UrbanTwin 4 implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make UrbanTwin lighter to download, give it a compositor-only signature intro with curved lines, a token-based design system and a polished layout at five viewports, without losing any feature.

**Architecture:** Sources stay in `src/` (vanilla JS parts concatenated by `build.mjs`, `style.css`, `index.html` template). Browser tests live in `test/ui/` (Node Playwright, `node test/ui/e2e.cjs [prefix]`, server on the repo root). Python e2e in `test/e2e/` and unit tests in `test/unit/` must stay green.

**Tech Stack:** JS (ES2020), three.js subset, CSS custom properties, Web Animations API, esbuild build, Playwright (Node) and Python Playwright for tests, PIL for asset conversion.

**Spec:** `docs/superpowers/specs/2026-12-18-urbantwin-premium-design.md`

## Global Constraints
- Every existing test keeps passing: `npm run test:unit`, `node test/ui/e2e.cjs`, `bash test/e2e/run_all.sh`.
- No new runtime dependency. No network host other than the ones already used.
- All user-visible strings go through `L(ru, en)`.
- Animations change only `transform` and `opacity` (an exception needs a ledger ruling).
- `prefers-reduced-motion: reduce` turns off all decorative motion.
- The built `index.html` is what GitHub Pages serves; rebuild with `node build.mjs --root` after every source change.

## Review Focus
1. **Very small or very wide screens during the intro** (360×800, 1920×1080, landscape phone 844×390): lines must start on the logo, leave the screen and never leave a stuck overlay. *Test in Task 2.*
2. **Skip during the intro** (click or key in the first 300 ms): the overlay goes and no animation keeps running. *Test in Task 2.*
3. **Browsers without WebP decode:** rasters still load (PNG fallback). *Test in Task 1 (route WebP to 404).*
4. **Tablet 768×1024 touch:** the lens bar shows labels and nothing overlaps. *Test in Task 4.*
5. **Keyboard users:** every control shows a visible focus ring. *Test in Task 3.*

---

### Task 1: Lighter page and rasters, transform-only bars
**Files:** `src/index.html`, `src/core.js`, `src/ui.js`, `build.mjs`, `src/data.js`, `src/style.css`, `data/*_sat.webp`, `data/*_dem.webp`, `pipeline/webp.py`, `test/ui/suites.cjs`
- [ ] Tests:
  - `perf: page embeds no raster logo`: the HTML has no `data:image/png;base64` other than the favicon, and the brand logo is an inline `<svg>`;
  - `perf: rasters load as WebP` (requests end in `.webp`);
  - `perf: PNG fallback when WebP is missing` (route `*.webp` → 404; the city still loads and the heat lens shows satellite data);
  - `perf: loading bars animate transform, not width`: `#lbar`, the intro bar and `#wload` bar use `transform`.
- [ ] Implement:
  - SVG `<symbol id="utlogo">` once in the body, and `<svg><use href="#utlogo"/></svg>` in the brand, loading card and welcome;
  - favicon: a 32-px PNG;
  - `loadRaster(url)` tries `.webp`, then `.png`;
  - `pipeline/webp.py` converts PNG → WebP lossless (`exact=True`) and checks the pixels;
  - bars use `scaleX`.
- [ ] Verify: `node test/ui/e2e.cjs perf:` PASS; full ui suite; unit; HTML gzip size before/after.

### Task 2: Signature intro
**Files:** `src/index.html` (intro markup + inline script), `src/style.css`, `src/ui.js` (`INTRO_MIN`, `introEnd`), `test/ui/suites.cjs`
- [ ] Tests:
  - `intro: all lines start together on the logo` (WAAPI start times equal within 1 ms; the first keyframe of each head lies on the logo box);
  - `intro: lines are curved` (the heading changes by ≥ 20° along every path);
  - `intro: lines end outside the viewport` (the last keyframe of every tail is off-screen);
  - `intro: about 2–3 s`;
  - `intro: only transform and opacity animate`;
  - `intro: skip removes everything`;
  - `intro: reduced motion has no lines`.
  - Update the existing intro tests (stripes → snakes) without weakening them.
- [ ] Implement as in the spec: snake geometry from the 18 logo origins, deterministic parameters, a capsule chain with per-capsule keyframes, and the halves' join.
- [ ] Verify: the intro tests, then the full suite. Screenshots of frames at 0.1, 0.6, 1.2, 1.8, 2.4 s on desktop and phone.

### Task 3: Design system and component polish
**Files:** `src/style.css`, `src/ui.js`, `src/engine.js` (hover from the ranking), `test/ui/suites.cjs`
- [ ] Tests:
  - `ds: tokens exist` (the `:root` custom properties listed in the spec);
  - `ds: focus ring on keyboard focus` (tab to a pill: outline visible);
  - `rank: active column marked and arrow shown`;
  - `rank: row hover highlights the district on the map` (`UT.E.hoverD` follows the hovered row);
  - `ds: section heads are micro-labels`.
- [ ] Implement:
  - tokens;
  - refactor colours, radii, shadows and spacing to tokens;
  - elevation rings;
  - focus-visible;
  - ranking header states and row hover → map highlight;
  - district hero polish;
  - lens bar polish.
- [ ] Verify: the full ui suite, plus screenshots at 1920 and 390.

### Task 4: Responsive pass
**Files:** `src/style.css`, `src/ui.js` (lens layout thresholds), `test/ui/suites.cjs`
- [ ] Tests: `layout: <viewport> no overflow and no overlap` for each of the five viewports. They check no sideways scroll, no overlap between `#top`, `#panel`, `#lens` and `#mapbtns`, and touch targets ≥ 40 px on touch.
- [ ] Implement: a tablet band (760–1099 px) with a narrower panel and a lens bar with labels, and a wider panel at ≥ 1600 px.
- [ ] Verify: the layout tests and screenshots of all five.

### Task 5: Verification, docs, ship
- [ ] Run the full ui suite, the unit tests and the Python e2e.
- [ ] Measure the HTML gzip size and the bytes per city before and after.
- [ ] Update the README, write the report in `docs/superpowers/reports/`, commit on `claude/urbantwin-premium` and push.
- [ ] Ask about the merge.
