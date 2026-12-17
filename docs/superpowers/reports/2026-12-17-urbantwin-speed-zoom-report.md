# UrbanTwin 3: скорость, жесты, телефон — отчёт

17 декабря 2026 · ветка `urbantwin-3-speed-zoom` (от `main` 1ce0a2e)

## Что изменилось

- Город разбит на участки по 1,5 км. Дальние участки рисуются упрощённо, а мелкие здания и второстепенные улицы появляются при приближении. Обзор Алматы на телефоне: было 4,74 млн треугольников и 83 вызова отрисовки, стало 0,39 млн и 43.
- Остался один цикл отрисовки. Раньше, в том числе в прошлой версии, при плавном зуме, инерции и облёте число отрисовок на кадр удваивалось каждый кадр: 135 отрисовок за 10 кадров. Теперь каждый кадр рисуется один раз.
- Жесты устроены как в картах:
  - щипок только приближает, а лёгкий поворот пальцев (до 12°) карту не крутит;
  - поворот двумя пальцами вращает карту;
  - движение двумя пальцами вверх-вниз наклоняет её;
  - двойное касание приближает;
  - колесо и тачпад приближают к курсору, не теряя ни одного движения.
- Город строится частями и не подвешивает страницу: при загрузке Алматы самая долгая задача занимает 67–87 мс.
- На телефоне есть нижняя панель слоёв, выдвижная карточка и компас. Учтена альбомная ориентация, а на ноутбуке панель сворачивается.
- Добавлены поиск районов и улиц и режим показа для выступления. Без 3D работает 2D-карта.

## Независимая проверка

Отдельный агент проверил всю ветку и вынес вердикт «вливать после исправлений». Он нашёл 2 серьёзные и 5 важных ошибок. Все исправлены, и для каждой сначала был тест, который падал.

Ещё две ошибки нашлись при исправлении:

- удвоение цикла отрисовки;
- поворот карты от дрожания пальцев при щипке.

## Тесты

- `npm run test:unit`: 50 тестов.
- `bash test/e2e/run_all.sh`: 135 проверок в 10 файлах (headless Chrome).
- `python3 test/pipeline/test_names.py`.

## Решения, принятые по ходу работы

Строки из журнала работы приведены как есть, по-английски. В каждой сказано, что решено, почему и во что обойдётся, если решение неверно.

- T6 test uses UT.camState() which no task declares. Ruling: add UT.camState hook in T6 (returns camState(), radians) — test needs it — cost if wrong: none.
- Task 1: Ruling: stepFrames draws only the last stepped frame (was every 6th) — SwiftShader frames of the old scene cost ~2.5 s, settling 40 frames would take minutes; animations still tick each frame — cost if wrong: a test hook skips intermediate draws, no user effect.
- Task 1: Ruling: completion test for Task 1 is the expected RED of test_budget (checked from its log) — the task's deliverable is a failing test — cost if wrong: none.
- Task 2: Ruling: flatLevel test values (7,8)→1 and (6.5,8)→1 contradicted the plan's own rule; kept the rule, fixed the expected values (→3) and added drapeMpp<MINOR_MPP cases that reach level 1 — cost if wrong: minor roads become geometry slightly farther out (more triangles at mid range; budget test guards it).
- Task 2: Ruling: "node --test test/unit/" cannot run in Node 22 (directory not accepted); script is "node --test test/unit/*.test.mjs" — cost if wrong: none.
- Task 4: Ruling: FLAT is exposed as flatTable() built on first use (plus pure flatLv(cls)) instead of a top-level const — COL lives in engine.js, later in the bundle, so a top-level table in chunks.js would hit the TDZ — cost if wrong: none; T6 calls flatTable().
- Task 5: Ruling: buildScene already calls buildGround in Task 5 (shader use waits for Task 6) — the task's test reads UT.E.ground after a city load — cost if wrong: ~one canvas pass of load time before it is used.
- Task 5: Ruling: texture sampler named groundSample(G, x, z), not groundAt — engine.js already declares groundAt (screen→ground picking) and the later declaration silently won — cost if wrong: none.
- Task 6: Ruling: removed dead builders tileGeo/boxGeo/drapeGeo from chunks.js (replaced by chunk builders) — cost if wrong: none.
- Task 6: Ruling: tier step-down uses the median of 20 frames (spec) instead of the old mean of 40; old DPR-only adaptation removed — cost if wrong: none.
- Task 7: Ruling: the plan's race snippet awaited each switchCity (no race); the test starts the two switches without awaiting — cost if wrong: none.
- Task 7: Ruling: cancellation uses a build token (E.buildId) checked after every slice instead of LOADSEQ — also covers zone-upload rebuilds, which have no seq — cost if wrong: none.
- Task 7: Ruling: buildChunks(C, G, focus, alive, add) adds meshes progressively via callbacks and buildScene resolves once far blocks are in (chunks continue in background; UT.ready waits for E.built); a block stays in far mode until all its chunks exist — spec: "город появляется, когда готовы блоки" — cost if wrong: brief coarse detail near the camera right after load.
- Task 7: Ruling: yields added in data.js fetchCity (decode steps) and boot.js rebuildCity, outside the task's file list — needed for the spec's 120 ms limit (was 279 ms there) — cost if wrong: none.
- Task 7: Ruling: slices yield through MessageChannel, not requestAnimationFrame — rAF would halve throughput (8 ms work per 16 ms frame) — cost if wrong: none.
- Task 7: Ruling: rebuildCity yields after district metrics and after the satellite statistics (with a stale-city check), and fetchCity after makeDEM — first full run measured 124 ms there — cost if wrong: none.
- Task 9: Ruling: angle checks compare azimuths modulo 360° (adiff) — Almaty starts at 174.8°, a 30° twist crosses ±180° and the plan's raw abs difference would fail a correct turn — cost if wrong: none.
- Task 9: Ruling: zoom-in limit check allows 0.01 m float slack on d ≥ 40 (d is clamped to exactly 40 and read back as 39.99999) — cost if wrong: none.
- Task 9: Ruling: a single tap (touch or mouse) now selects a district after the 300 ms double-tap window, so a double tap zooms without first flying to a district — cost if wrong: selection feels 0.3 s slower.
- Task 9: Ruling: test hooks UT.hT and UT.view('mountain') added in boot.js (harness cam() and the plan's mountain view need them) — cost if wrong: none.
- Task 10: Ruling: phones turned sideways (≥760 wide, <500 tall) use the laptop layout with the side panel folded and compact bars; the quality tier treats coarse-pointer small screens as phones (middle tier) — spec names the 844×390 case but not its layout — cost if wrong: landscape users see a slightly different arrangement than portrait.
- Task 10: Ruling: the folded laptop panel is a 56 px button card, not a full-height rail — a full-height empty white strip looked broken in review — cost if wrong: none.
- Task 10: Ruling: search and show buttons stay hidden until their modules exist (Tasks 12–13) — no dead buttons in between — cost if wrong: none.
- Task 10: Ruling: the peek summary line hides while the sheet is up — it repeated the card header — cost if wrong: none.
- Task 11: Ruling: the 150 KB limit is checked on the gzip-compressed file (what GitHub Pages sends) — 3,437 Almaty streets cannot fit raw (446 KB raw, 148 KB compressed) — cost if wrong: if "raw" was meant, Almaty/Astana/Shymkent/Atyrau exceed it.
- Task 11: Ruling: the 5th field is a list of delta-coded line parts, not one line — a named street often has disjoint pieces; same-named streets more than 250 m apart become separate entries — cost if wrong: none.
- Task 11: Ruling: names.py copies the projection formula instead of importing extract.Proj — extract.py imports osmium at module level — cost if wrong: none (same constants).
- Task 11: Ruling: line simplification 16 m (was 12 m on the first run, which gave Almaty 152 KB compressed) — cost if wrong: street highlight follows curves a little less tightly.
- Task 12: Ruling: the search normaliser is named searchNorm, not normName — core.js already declares normName (CSV district matching); two declarations in the shared bundle scope are a syntax error — cost if wrong: none.
- Task 12: Ruling: unit test streets use the Task 11 schema (list of line parts) instead of the plan's single flat line — cost if wrong: none.
- Task 12: Ruling: equal matches rank longer streets first (plan: shorter names first) — "проспект Абая" was listed below short "улица Абая" stubs — cost if wrong: ordering preference only.
- Task 12: Ruling: UT.lastPick defined with Object.defineProperty — a getter spread into UT is copied once as a value — cost if wrong: none.
- Task 13: Ruling: show keys are caught on window in the capture phase and stopped there — the map controller also uses arrow keys for panning — cost if wrong: none.
- Task 13: Ruling: during the show the selected district is set without selectD (no sheet/panel side effects) and restored on exit; the phone gets "Режим показа" as the last item of the city menu — the phone header has no other menu — cost if wrong: none.
- Task 13: Ruling: the e2e test also checks resume (advances 8 s after P) and that the panel returns on exit — cost if wrong: none.
- Final: Ruling: M5 (landscape: opening the panel clips the lens bar) re-graded Minor → Important — review focus 3 requires the lens bar to fit at 844×390, and the I4 fix opens the panel there on every district pick — cost if wrong: one CSS change more than needed.
- Final: Ruling: "pinch rotation has no dead zone" (reviewer set aside as the spec's mapping) is now a finding, Important — real fingers change their angle by 5–15° during a pinch, so every pinch turns the map a little; Google/Yandex Maps do not, and the spec's anti-goal is gestures that differ from them, and the user's complaint was zoom that does not work normally. Fix: rotation starts after the fingers turn 12°, then follows them — cost if wrong: a deliberate twist turns the map 12° less than the fingers.
- Final: Ruling: Int16 decimetre building heights overflow above ~3.2 km — storage format unchanged from main; no building in the 7 cities comes close — cost if wrong: one wrongly drawn height.
- Final: Ruling: a zone upload during an in-flight city switch pairs the new city's CUSTOM with the old CURC — data flow unchanged from main; needs a drop within the seconds of a switch — cost if wrong: zones attached to the wrong city until reload.
- Final: Ruling: hidden labels (opacity 0) stay in the Tab order — unchanged from main, outside this plan — cost if wrong: keyboard users tab through invisible labels.
- Final: Ruling: an exception inside buildScene/buildChunks leaves the loader up — error handling unchanged from main; no failing input is known — cost if wrong: a stuck loading screen for such a city.
- Final: Ruling: Ctrl + mouse wheel zooms like a trackpad pinch (≈×2.7 per notch) — browsers report trackpad pinches as ctrl+wheel, so the two cannot be told apart — cost if wrong: Ctrl+wheel mouse users zoom fast.
- Final: Ruling: while a city loads, a moving terrain can briefly sample the previous city's ground texture — needs the user to move the map during the load; cosmetic, gone when the ground is painted — cost if wrong: a flash of wrong colours.
- Final: Ruling: whether the Claude viewer serves *_names.json compressed — the host decides; the file loads only when search opens — cost if wrong: Almaty's first search waits for 446 KB.
- Final: Ruling: Cyrillic queries do not find Latin-only street names (0–16 per city) — too few to warrant transliteration now — cost if wrong: those streets are found only by Latin spelling.
- Final: Ruling: the show's final ranking has no height limit for dozens of uploaded zones — the spec's scenarios use the cities' 6–13 districts — cost if wrong: the list runs off screen for very large uploads.
- Final: Ruling: dropping a file during the show swaps the districts under the step list — the show is for presenting, not editing — cost if wrong: wrong captions until the show is restarted.
- Final: Ruling: whether the 88 px folded sheet fits on every phone — checked at 390 px wide in the phone screenshots; narrower phones untested — cost if wrong: the summary line truncates on 320 px screens.
- Final: Ruling: after a flight dips into terrain, followTerrain lifts the camera without re-aiming — the app's flight targets stay above ground — cost if wrong: a slightly off-centre view after such a flight.
- Final: Ruling: a two-finger tap zooms out even if the remaining finger then drags; a small fling can follow a pinch — rare edge timing, same family as other map apps — cost if wrong: an unexpected zoom-out or slide.
- Final: Ruling: new finding during the fix pass (Critical, not in the review, also on main): render loops multiplied — loop() cleared E.raf before E.ctl.update(), whose redraw requests booked a second rAF loop, so every frame in which the controller moves the camera (wheel smoothing, inertia, fly-around; on main: MapControls damping) doubled the loops: 135 draws in 10 frames. Fix: E.raf stays set while a frame runs; the loop books the next frame itself — cost if wrong: none; the e2e tests never saw it because they step frames by hand, so test_frames.py runs on the app's own clock.
- Final: Ruling: the reviewer's predicted I1 failure during a real city load does not reproduce in headless Chrome (Astana load kept 'high' on the old code); its mechanism does (redraws every 40 ms from a background build lowered the tier to 'mid'), so the test reproduces the mechanism — cost if wrong: none.

## Отложенные мелочи

- M1 a cancelled zone rebuild still runs its camera/rise/loader steps (final state correct).
- M2 near ground without parks/water/minor streets for the seconds until the first blocks finish (corrects the Task 7 ruling's stated cost).
- M3 Q/E/H shortcuts do not work on the Russian keyboard layout (e.key instead of e.code).
- M4 arrow keys no longer scroll the side panel.
- M6 in 2D, picking a street closes search and does nothing.
- M7 the street highlight keeps the render loop at full frame rate for 6 s.
- M8 dead code in the bundle (flatChunks, farFlat, buildGround, nextFrame).
- M9 Almaty street names have 2 KB of headroom under the 150 KB limit.
- M10 README omits right/ctrl-drag, double-click, two-finger tap and the landscape layout.
