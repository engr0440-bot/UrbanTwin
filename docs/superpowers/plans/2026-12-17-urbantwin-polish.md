# UrbanTwin improvements: implementation plan

> **In this repository:** the plan was carried out on the artifact copy, a single built `index.html`. The same changes were then moved into `src/` (built by `node build.mjs --root`). The tests from `test/e2e.cjs` and `test/suites.cjs` now live in `test/ui/`. Two things differ from the plan on the website (GitHub Pages): the Open-Meteo block stays and runs only outside Claude, and Share copies the site's own address. See `docs/superpowers/reports/2026-12-18-urbantwin-polish-report.md`.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make UrbanTwin presentation-ready. The ranking and chart no longer clip, sharing works, "air now" works, the presentation can narrate, and the intro and UI get animations. The look stays the same, refined with the logo's colours.

**Architecture:** All changes go into the single-file app `site/index.html`: its CSS block (lines ~13–407), body markup (~410–444) and app script (lines ~4273–7908 of the original). The bundled three.js part is not touched. New features hang off the existing state `S`, the `act()` dispatcher, `render*()` functions and `initCaps()`. Platform features come through `window.claude.use('sample'|'tts'|'ui')` and are null-safe.

**Tech Stack:** Vanilla JS and CSS in one HTML file. Node + Playwright (preinstalled Chromium with swiftshader) drives the tests against `python3 -m http.server 8765` serving the folder with the built page.

**Spec:** `docs/superpowers/specs/2026-12-17-urbantwin-polish-design.md`

## Global Constraints

- Only `site/index.html` changes. The data files stay as they are, and only `index.html` is republished.
- No new libraries and no network requests to other hosts (CSP). Remove the Open-Meteo code.
- Every new user-visible string is bilingual via `L(ru, en)`.
- Text from Claude or the web is escaped with `esc()` or set via `textContent`. Links render only for `https://` URLs.
- Hash names use only `[a-z0-9-]`, always start with a city id and never equal `settings|sidebar|customize|upgrade|downloads|comment-*`.
- Motion: the base CSS state is the final state, and keyframes animate *from* the start state. The existing `prefers-reduced-motion` rule must leave everything visible and static. JS count-ups respect `reduceMotion()`.
- Keep localStorage key `urbantwin2.prefs` and its fields. A new optional field `narr` (boolean) is allowed.
- Keep `window.UT` hooks backward compatible. New hooks: `introState()`, `rankOrder()`, `hash()`.
- The page works at 390–400 px and ~700 px wide without sideways page scroll.
- Capabilities are declared before publishing: `{downloads:{}, sample:{webSearch:true}, tts:{}, ui:{claims:"all"}}`.
- Update `<meta name="claude:search">` as the last edit.
- No git repo: checkpoint with `cp site/index.html checkpoints/<task>.html`.

## Review Focus

1. **Viewer with no Claude capabilities** (signed-out public link: `window.claude` missing or `use()` → null). There are no air, narration or platform-share controls, Share falls back to copying the link, and nothing throws. *Tests: Task 5, 6, 7 run once with `claude: null`.*
2. **Bad deep links** (`#oskemen-nonexistent-lst`, `#settings`, `#OSKEMEN`, `#oskemen-`). A known city and lens apply, unknown parts are ignored and there are no console errors. *Test: Task 6.*
3. **Language switch mid-session.** The hash does not change, new strings switch, and narration speaks English with `language:'en'`. *Tests: Task 6, Task 7.*
4. **Phone 390×844.** Ranking cards, the Share button, the air section and the intro fit: `scrollingElement.scrollWidth <= innerWidth`, and every rank row shows all 5 values. *Tests: Task 2, 4, 8.*
5. **Clicks and keys during the intro, or a hot reload.** The overlay never sticks: it is removed at most 8 s after `UT.ready()`, and with `claude.hot.data` it is removed at boot. *Test: Task 8.*

---

### Task 1: Test harness

**Files:**
- Create: `test/e2e.mjs` (runner + helpers + suites; later tasks append suites)

**Interfaces:**
- Produces: `open(opts) → {page, calls, errors}` where `opts = {claude: 'fake'|null, webSearch=true, tts=true, ui=true, hot=null, hash='', mobile=false, reducedMotion=false, intro=false, first=false, sampleReply}`.
  - Routes every city except `oskemen` to 404.
  - Sets prefs `{lang:'ru', role: first?undefined:'skip', city:'oskemen', lens:'idx'}`.
  - Sets `window.__UT_NOINTRO=1` unless `intro`.
  - Installs a fake `window.claude.use(name)` through an init script. The fake records into `window.__calls`:
    - `sample(input, opts)` → `sampleReply` or a default JSON reply, plus `sources`, and `sample.limits()` → `{webSearch}`.
    - `tts.speak/stop/pause/resume/onState` resolves speak after 300 ms.
    - `ui.share({at, change})` returns `{set(s)}` and calls `change({open:false})`.
  - `errors` collects `pageerror` events and console errors that do not come from WebGL perf warnings.
- `ready(page)` waits for `UT.ready()`.
- `test(name, fn)` plus `run(filter)`: one line per test, PASS/FAIL, exit code 1 on any failure.

- [ ] **Step 1:** Write the harness and one smoke test, `smoke: app boots with no page errors`. It asserts `errors.length === 0` and `await page.evaluate(() => UT.CITY.ds.length) === 7`.
- [ ] **Step 2:** Run `node test/e2e.mjs smoke`. Expected: PASS against the unmodified copy.

### Task 2: Ranking: all columns visible, sortable, tinted cells

**Files:** Modify `site/index.html`: `rankView()`, CSS `.rank*`, `act()` (new `rsort`), `#panel` width rule, `updOff()`.

**Interfaces:**
- Produces:
  - `S.rk = {k:'idx', dir:1}`. `dir:1` means best first, so ascending for `BAD[k]`, otherwise descending; `idx` is descending.
  - `act('rsort:<k>')`: the same `k` flips `dir`, a new `k` sets `dir=1`.
  - `UT.rankOrder() → number[]` returns the district indices as shown.
  - Each metric `<th>` has `aria-sort` set to `ascending`, `descending` or `none` and wraps a `<button data-act="rsort:k">`.
- Cell tint is `ramp(RAMP.idx, norm(k, v, CITY.bounds))` mixed 78% toward white, applied as an inline `background`.
- On desktop (≥760 px) the panel grows to `min(600px, 100vw - 120px)` while `S.tab==='rank'` (body class `rank-wide`, animated width) and `updOff()` uses the new rect.
- On phones the table restacks to a 2-line row: rank, name and index on line 1, and the five tinted mini-cells with small labels on line 2.

- [ ] **Step 1: Failing tests**
  - `rank: all 8 columns visible on desktop`: every `.rank th` rect lies inside `#panel`'s rect, and `.scroll`'s scrollWidth ≤ clientWidth + 1.
  - `rank: sort by air`: click `[data-act="rsort:pm"]`. `rankOrder()` equals the indices sorted by `pm` ascending, and `aria-sort` is `ascending`. Click again: the order is reversed and `aria-sort` is `descending`.
  - `rank: phone shows 5 values per row`: on mobile, every row's 5 metric cells are inside the viewport and `scrollingElement.scrollWidth ≤ innerWidth`.
  - `rank: cells tinted`: every metric `td` has a non-empty `style.background`.
- [ ] **Step 2:** Run `node test/e2e.mjs rank`. Expected: FAIL (columns clipped, no `rsort`).
- [ ] **Step 3:** Implement as specified above.
- [ ] **Step 4:** Run `node test/e2e.mjs rank`. Expected: PASS. Then run `smoke`: PASS.
- [ ] **Step 5:** `cp site/index.html checkpoints/t2.html`

### Task 3: Scatter: no overlapping labels, both axis titles

**Files:** Modify `drawScatter()` and CSS `.scat*`.

**Interfaces:**
- `drawScatter()` measures label widths with a shared canvas context (`11.5px` Onest, 500 weight).
- For each point, try candidate offsets in order: right, left, above, below, then the four diagonals. Keep the first box that does not intersect earlier labels, any point circle (r + 2), or the axis or tick-label bands, and that stays inside the plot. If none fits, draw no text; the `<title>` stays.
- The Y axis title is a `<text class="al" transform="rotate(-90)">`. The X title is centred under the ticks. Padding becomes `p = {l:52, r:14, t:14, b:44}`.

- [ ] **Step 1: Failing tests** (Analysis tab, default `green`/`lst`, then repeat for `transit`/`pm`)
  - `scatter: labels clear`: no two `.pl` bboxes intersect, no `.pl` bbox intersects any `circle.pt` bbox, and all of them lie inside the viewBox.
  - `scatter: axis titles`: there are exactly 2 `.al`, one with `rotate(-90)`, and their texts start with the metric names.
- [ ] **Step 2:** Run `node test/e2e.mjs scatter`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `node test/e2e.mjs scatter`. Expected: PASS.
- [ ] **Step 5:** Checkpoint `t3`.

### Task 4: Lens bar and legend with chat open; wrapping chat chips

**Files:** Modify `renderLens()`, `legendHTML()`, CSS `#lens/.lbox/.seg/.lg/.chips/.chip`, plus a ResizeObserver named `lensRO`.

**Interfaces:**
- `fitLens()`: when `.lbox` scrollWidth > clientWidth, add `#lens.compact`. In compact mode the legend moves above the buttons, and inactive lens buttons show only their icon (the label stays for screen readers). Remove the class when space allows.
- `legendHTML(k)`: when the unit is `%`, both ends carry `%`.
- `.chips` wraps with `flex-wrap:wrap` and `.chip` keeps `white-space:normal`.

- [ ] **Step 1: Failing tests** (desktop 1440×900, `UT.toggleChat(true)`; then 1024×768)
  - `lens: nothing clipped with chat open`: every `.seg button` has scrollWidth ≤ clientWidth, `.lbox` has scrollWidth ≤ clientWidth, and neither `.lg span` rect intersects the `.lg i` rect.
  - `lens: transit legend has % on both ends`: after `UT.setLens('transit')`, both `.lg b` texts end with `%`.
  - `chat: chips wrap`: `.chips` has scrollWidth ≤ clientWidth on desktop and mobile, and every `.chip` rect lies inside `#chat`.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `node test/e2e.mjs lens chat`. Expected: PASS.
- [ ] **Step 5:** Checkpoint `t4`.

### Task 5: "Air now" through Claude web search (replaces Open-Meteo)

**Files:**
- Modify `cityView()` (new section), `initCaps()`, `act()` (`airnow`), and `aiTools()` (`live_now` comes from `AIR`).
- Delete `LIVE`, `getJSON`, `loadLive`, `liveOf` and `windName`, the boot call to them, the Open-Meteo text in `dataView()`, and the `.live`/`.kpis` CSS.

**Interfaces:**
- `let AIRWS = false` is set in `initCaps()` from `(await SAMPLE.limits()).webSearch` inside try/catch.
- `const AIR = {}` maps city id to `{st:'loading'|'ok'|'err', pm, aqi, time, place, note, src:[{url,title}], msg}`.
- `airNow()` calls `SAMPLE(prompt, {webSearch:true, modelTier:'default', cache:false})`. The prompt names the city in English plus "Kazakhstan" and asks for JSON only: `{"pm25":number|null,"aqi":number|null,"time":string,"station":string,"note":string}`. `note` is one sentence in the UI language comparing the reading with the WHO 24-hour guideline of 15 µg/m³.
- Parsing takes the first `{…}` with `JSON.parse` and accepts `pm25` in `(0, 1000)`. If that fails, it shows the plain text answer.
- Errors: `not_granted` sets `AIRWS=false` and hides the section. `rate_limited` shows "Слишком много запросов. Попробуйте через минуту." with its EN version. Anything else shows "Не удалось найти данные. Попробуйте позже." with its EN version.
- The section renders only when `SAMPLE && AIRWS`. It shows the value coloured by PM2.5 band (≤15 good, ≤35 moderate, ≤55 bad, above that very bad, reusing `--good`/`--bad` tones), the station, time, note and up to 3 https source links, with a refresh button.

- [ ] **Step 1: Failing tests**
  - `air: button only with web search`: fake `webSearch:true` → `[data-act=airnow]` is present. `webSearch:false` → absent. `claude:null` → absent.
  - `air: renders reading and https sources`: the fake reply is `{"pm25":38.2,...,"note":"<img src=x onerror=alert(1)>"}` with sources `[https://a.example/x, http://b.example/y]`. Click: the last `sample` call has `opts.webSearch===true` and its prompt contains `Oskemen`. The section text contains `38`, there is exactly 1 link (`https://a.example/x`) and there is no `img` element in the section.
  - `air: not_granted hides`: the fake rejects with `{code:'not_granted'}`. After the click there is no `[data-act=airnow]`.
  - `air: no open-meteo requests`: no request URL contains `open-meteo` during boot.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `node test/e2e.mjs air smoke`. Expected: PASS.
- [ ] **Step 5:** Checkpoint `t5`.

### Task 6: Deep links and Share

**Files:** Modify `boot()`, `selectD()`, `unselect()`, `setLens()`, `rebuildCity()`, `renderTop()`, `act()`, `initCaps()` and the top-bar markup (new `#bShare`).

**Interfaces:**
- `dslug(d)`: lowercase ASCII from `d.en || translit(d.label||d.ru)` with non-alphanumerics turned into `-`, trimmed, and unique within the city (suffix `-2`, `-3`, …).
- `hashOf() → string` returns `city[-district][-lens]`; the lens is omitted when it is `idx`.
- `syncHash()` calls `location.replace('#'+hashOf())` when the hash differs, and remembers the value in `HASHSET`.
- `parseHash(h) → {city, slug, lens} | null`. Matching is case-insensitive: city is the first token, lens the last token if it is in `LENS`, and the slug is whatever lies between.
- `applyHash(h)` switches city if needed (awaits), then sets the lens and selects the district by slug. Unknown parts are ignored.
- On boot a valid hash overrides prefs for this visit and suppresses the welcome without saving a role. A `hashchange` listener applies hashes that differ from `HASHSET`. `syncHash()` runs at the end of `rebuildCity`, `selectD`, `unselect` and `setLens`.
- Share (`act('share')`): if `UISH` (the handle from `ui.share({at:#bShare, change})`) exists and its last state is non-null, call `UISH.set({open:!state.open})`. Otherwise copy `ARTURL+'#'+hashOf()` to the clipboard and toast "Ссылка скопирована" with its EN version. If the clipboard fails, toast the link itself for 8 s.
- `ARTURL` is the artifact's claude.ai URL.
- `UT.hash()` returns `hashOf()`.

- [ ] **Step 1: Failing tests**
  - `link: opens district and lens`: `hash='#oskemen-'+slugOf0+'-lst'` with `first:true` gives `S.sel===0`, `S.lens==='lst'` and a hidden welcome.
  - `link: state writes hash`: `setLens('pm')` gives `location.hash==='#oskemen-pm'`. `selectD(1)` gives `'#oskemen-'+slug1+'-pm'`.
  - `link: hashchange applies`: setting `location.hash='#oskemen-green'` gives `S.lens==='green'` and `S.sel===-1`.
  - `link: bad hashes ignored`: `#oskemen-nonexistent-lst` gives city oskemen, sel −1, lens lst. `#settings` gives the start view. Both produce no `errors`.
  - `link: language switch keeps hash`: after `act lang` the hash is unchanged.
  - `share: copies link without ui`: run with `ui:false` and clipboard permissions. After the click the clipboard is `ARTURL + '#oskemen'` and `#toast.on` is set.
  - `share: opens platform share with ui`: the fake share `set` is called with `{open:true}`.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `node test/e2e.mjs link share smoke`. Expected: PASS.
- [ ] **Step 5:** Checkpoint `t6`.

### Task 7: Narrated presentation

**Files:** Modify `initCaps()` (`TTS`), `renderShow()` (speaker toggle `data-act="shownarr"` with `aria-pressed`), `showGo()`, `showPause()`, `stopShow()`, `act()`, and `saveState`/`loadState` (`narr`).

**Interfaces:**
- `narrText(step) → string`:
  - intro: city, district count and direction;
  - district: name, index, rank of N, main problem or "острых проблем нет", and the best measure with its gain;
  - final: the best and the worst district with their indices.
- `speakStep(n)` calls `TTS.speak(text, {language: S.lang==='en'?'en':'ru'})` and returns its promise.
- With narration on, `showGo` arms no 8 s timer. When the speech resolves and the same step is still current and not paused, it arms `showArm(1200)`. On a rejection it arms `showArm(4000)`.
- Pause calls `TTS.pause()` or `TTS.resume()`. Stop and turning narration off call `TTS.stop()`.
- The button is rendered only when `TTS` is set. It defaults to off and is remembered in prefs.

- [ ] **Step 1: Failing tests**
  - `narr: hidden without tts`: `tts:false` → `startShow()` renders no `[data-act=shownarr]`.
  - `narr: speaks and advances`: click the toggle. A `speak` call's text contains `Усть-Каменогорск`. After ~1.8 s, `showState().n===1` and the last `speak` text contains `dl(ds[top])`.
  - `narr: stop silences`: `showstop` → `tts.stop` is called.
  - `narr: english`: with `S.lang='en'`, `speak` opts `.language==='en'`.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `node test/e2e.mjs narr`. Expected: PASS.
- [ ] **Step 5:** Checkpoint `t7`.

### Task 8: Intro: logo draws, stripes spread to the screen edges, UI flies in

**Files:** Modify the body markup (new `#intro` first in body with an inline SVG: the vector logo as two stroked polylines in brand cyan and green, plus a stripe layer), CSS (`#intro*`, `body.ui-in` entry keyframes for `#top/#panel/#lens/#mapbtns/#welcome .wcard`), `progress()`/`setLoading()` (route to the intro while it is on), `boot()`, and `testHooks()`.

**Interfaces:**
- CSS-only phase A, 0–0.9 s: the logo strokes draw using `pathLength=1` and the dash offset.
- Phase B, 0.5–1.6 s: 14–18 isometric stripes (90°, ±30°) grow from the logo to beyond the viewport edges. They are built by JS at boot from `innerWidth`/`innerHeight` so they reach every edge.
- `introEnd(fast)` runs when the city is ready and at least 1.7 s have elapsed. A click or key during the intro sets `fast`. A guard timer forces the exit 8 s after ready. The exit:
  - fades the background;
  - flies the logo to `.brand img`'s rect with a transform transition;
  - adds `body.ui-in` for staggered entries;
  - removes `#intro` after 900 ms.
- `boot(hot)` with hot data removes `#intro` at once. `__UT_NOINTRO` removes it at once too.
- Under reduced motion the static logo shows, with no stripes and a plain fade.
- `UT.introState() → 'on'|'out'|'done'`.

- [ ] **Step 1: Failing tests**
  - `intro: plays and ends`: `intro:true`. At t≈300 ms, `#intro` exists, contains `svg .ut-c` and `svg .ut-g`, and has ≥12 `.stripe`. Within 8 s of `UT.ready()`, `introState()==='done'`, `#intro` is gone and `#top` opacity is 1.
  - `intro: stripes reach edges`: at least one stripe endpoint lies beyond each viewport edge (desktop and mobile).
  - `intro: click skips`: clicking during the intro makes `introState()` `done` within 1.5 s after ready.
  - `intro: reduced motion`: `.stripe` count is 0 or they are hidden, and the intro is done within 1.5 s after ready.
  - `intro: hot reload skips`: `hot:{data:{city:'oskemen',role:'skip'}}` → `#intro` is gone before `UT.ready()`.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement. The vector logo is traced from the 79×96 PNG: cyan and green isometric prisms with stroke width ≈ 6 in that unit space.
- [ ] **Step 4:** Run `node test/e2e.mjs intro smoke`. Expected: PASS. Take screenshots at 0.3, 0.9, 1.5 and 2.4 s plus after the end (desktop and mobile) and look at them.
- [ ] **Step 5:** Checkpoint `t8`.

### Task 9: Visual refinement and UI motion

**Files:** CSS tokens and components; `renderTabs()` (sliding indicator `.tind`); `renderLens()` (sliding `.sind`); `districtView()` (index ring `.ring` with `aria-label`, count-up via `countUp(el, to, ms)`); `renderPanel()` (content entry class `pin`); `msgHTML` (entry animation); `renderShow()` (step progress bar `.shprog` animating over the step time, paused with the show); `toast()`; welcome card stagger.

**Interfaces:**
- Tokens: `--b1:#00BDE8` and `--b2:#13D27A` (logo cyan and green), with `--grad:linear-gradient(120deg,var(--b1),var(--b2))`, used for the wordmark "Twin", the active-tab indicator, progress bars and the show progress.
- Data ramps are unchanged.
- `countUp(el, to, ms=700, d=0)`: with `reduceMotion()` it sets the final text immediately.
- Indicators move with a 260 ms transform/width transition and are positioned from the active button's `offsetLeft`/`offsetWidth` after each render and on resize.

- [ ] **Step 1: Failing tests**
  - `ui: tab indicator follows active tab`: click the "Рейтинг" tab. After 400 ms, the `.tind` left matches the active tab button's left within 2 px.
  - `ui: lens indicator follows`: `setLens('lst')` makes `.sind` align with the active lens button.
  - `ui: index ring`: `selectD(0)` → `.ring` exists, its `aria-label` contains `nf(idx)`, and after 1 s `.score b` text equals the rounded idx.
  - `ui: reduced motion is static`: the computed `transition-duration` of `.tind` is `0s`.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement. Invoke `frontend-design` first for the refinement pass and keep the light Onest look.
- [ ] **Step 4:** Run `node test/e2e.mjs ui`. Expected: PASS. Then run the whole suite `node test/e2e.mjs`: all PASS.
- [ ] **Step 5:** Checkpoint `t9`.

### Task 10: Final pass and publish

- [ ] **Step 1:** Update `<meta name="claude:search">`: add the link sharing for district and layer, "air now" through Claude web search, and the narrated presentation. Keep it under 600 characters.
- [ ] **Step 2:** Run the full suite, then `shoot.js` desktop + mobile + EN. Review the screenshots against design.md items 1–8.
- [ ] **Step 3:** `read_declaration` → `declare_capabilities` with `{downloads:{}, sample:{webSearch:true}, tts:{}, ui:{claims:"all"}}`, `shared_live:'public'`, `artifact_title:'UrbanTwin'`.
- [ ] **Step 4:** `get_artifact` for the live version → `publish_files` patch with `index.html` only, `shared_live:'public'`, `artifact_title:'UrbanTwin'`.
- [ ] **Step 5:** Report to the user in Russian: what changed and the link.
