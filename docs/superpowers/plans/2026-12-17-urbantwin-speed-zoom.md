# UrbanTwin 3: скорость, приближение, удобство — план реализации

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** UrbanTwin плавно работает на обычном телефоне, приближается как карты, на телефоне карта на весь экран, есть поиск районов и улиц и режим показа.

**Architecture:** Город режется на чанки 1,5 км (= `meta.tile`) и блоки 4×4 чанка; каждый кадр `applyLOD()` выбирает для блока дальний меш или чанки, а в чанке — префикс зданий, отсортированных по размеру, и уровень плоских слоёв; мелкие улицы и зелень вдали — текстура земли (Canvas2D) в шейдере рельефа. Свой контроллер камеры заменяет `MapControls`. Вёрстка телефона, поиск и показ — новые модули поверх существующего UI.

**Tech Stack:** three.js r170 (WebGL2), earcut, esbuild (сборка в один `index.html`), Node 22 `node --test` (модульные тесты чистых функций), Python 3 + Playwright + headless Chrome/SwiftShader (e2e), pyarrow/shapely (скрипт названий улиц).

**Spec:** `docs/superpowers/specs/2026-12-17-urbantwin-speed-zoom-design.md`

## Global Constraints

- Один `index.html` + папка `data/`; работает на GitHub Pages и как артефакт Claude; без внешних скриптов во время работы.
- three.js r170 (WebGL2), iOS Safari и Android Chrome.
- Данные не перекачиваются: всё строится из нынешних `data/*.json`; названия улиц — из `pipeline/ovt/<город>_segment.parquet`.
- Бюджет телефона (390×844, уровень «средний»): общий вид ≤ 500 тыс. треугольников, стартовый вид ≤ 900 тыс., вид с 400 м ≤ 500 тыс.; вызовов отрисовки ≤ 250. Ноутбук (1440×900): ≤ 1,5 млн и ≤ 400.
- Общий вид на телефоне ≥ 4× быстрее нынешнего: ≤ 580 мс на кадр в SwiftShader.
- Чанк 1,5 км; блок 4×4 чанка; порог дальнего блока 20 м; K: высокий 1,2, средний 1,5, низкий 2,5.
- Уровни качества: высокий (DPR ≤ 2, тени 4096), средний (DPR ≤ 1,5, тени 2048), низкий (DPR 1,0–1,25, без теней); шаг вниз при медиане 20 кадров > 28 мс.
- Текстура земли: рамка района города + 500 м, 2048 px по длинной стороне; R — оттенок зелени, G — покрытие зеленью, B — вода, A — улицы; гаснет вблизи на отрезке [0,6·D; 0,9·D], где D — дистанция включения геометрии.
- Тени: пересчёт через 250 мс покоя и только при смещении > 25% охвата.
- Жесты: щелчок колеса ×1,3 (deltaY 100); щипок трекпада exp(−deltaY·0,01); доводка ≈120 мс; режим двух пальцев выбирается после 12 px; наклон, если расстояние меняется < 5%, угол < 5°, |dy| > 2|dx|; d 40 м…75 км; наклон до 77° вблизи и до 57° издалека; камера ≥ 15 м над рельефом.
- Загрузка: куски ≤ 8 мс; самая длинная задача главного потока при загрузке Алматы ≤ 120 мс на сервере.
- Поиск: `data/<город>_names.json` ≤ 150 КБ; без учёта регистра и «ё»; начало слова и подстрока; латиница ↔ кириллица; группы «Районы», «Улицы»; подсветка улицы 6 с.
- Показ: заставка → районы от комфортного к проблемному → итоговый рейтинг; облёт ≈2,5 с; автопереход 8 с; клавиши →/←, пробел/PageDown/PageUp, P, Esc; на телефоне тап по правой/левой половине.
- Текст интерфейса — через `L(ru, en)`, обычный регистр, простые глаголы. Контраст цифр индекса ≥ 4,5:1 (мелкий текст), ≥ 3:1 (крупный); легенда 13 px.

## Review Focus

1. Смена города, пока предыдущий ещё строится по чанкам: на сцене только меши нового города (тест в задаче 7).
2. Слои «Жара»/«Зелень» вблизи и вдали: зелень скрыта и в геометрии, и в текстуре, вода и улицы остаются (тест в задаче 6).
3. Поворот телефона (844×390) и изменение размера окна: шапка и панель слоёв помещаются, бюджет держится (тест в задаче 10).
4. Упор в пределы масштаба и наклона в горах Алматы: камера не уходит под рельеф, нет NaN (тест в задаче 9).
5. Загрузка своих зон (GeoJSON): здания перекрашиваются по новым зонам, чанки пересобираются (тест в задаче 6).

---

### Task 1: Тестовый стенд и проваленный тест бюджета

**Files:**
- Create: `test/unit/load.mjs`, `test/e2e/harness.py`, `test/e2e/test_budget.py`, `test/e2e/run_all.sh`
- Modify: `src/boot.js` (хуки `UT`), `package.json` (скрипт `test:unit`), `.gitignore` (`test/shots/`)

**Interfaces:**
- Produces: `load(files: string[], names: string[], globals?: object) → object` — исполняет `src/<files>` в `vm`-контексте и возвращает названные объявления. Стенд: `open_app(p, kind: 'phone'|'desktop', city='almaty') → (browser, ctx, page)`; `wait_city(page, city)`; `draw_now(page) → {'calls','tris'}`; `frame_ms(page, n=2) → float`; `set_view(page, name)` (вид + 40 кадров по 16 мс, чтобы всё улеглось); `wait_rebuild(page)`; `check(cond, msg)`; `done()` (код выхода 1 при провалах). Стенд ставит `window.__perf = { long: [[start, ms]…] }` через `PerformanceObserver('longtask')`. Хуки страницы: `UT.view(name: 'home'|'start'|'mid'|'close')`, `UT.drawNow() → {calls, tris}` (полный `draw()`, включая будущий `applyLOD`), `UT.timeFrames(n) → ms` (draw + `readPixels` 1×1 для синхронизации).

- [ ] **Step 1: Подготовить репозиторий** — `npm ci` в `/home/claude/urbantwin`; `test/shots/` в `.gitignore`; `"test:unit": "node --test test/unit/"` в `package.json`.
- [ ] **Step 2: Написать `harness.py`** по образцу `ut2/test/perf.py`: Chrome `--use-angle=swiftshader`, телефон 390×844 DPR 3 `is_mobile/has_touch`, ноутбук 1440×900 DPR 1, `__UT_MANUAL = true`, `reduced_motion='reduce'`, внешние запросы прерываются; `view 'start'` до задачи 6 равен `'home'`.
- [ ] **Step 3: Добавить хуки `UT.view`, `UT.drawNow`, `UT.timeFrames` в `src/boot.js`** (`mid` = центр стартового вида, d 3000, p 0,9; `close` = тот же центр, d 400, p 1,0).
- [ ] **Step 4: Написать проваленный тест бюджета**

```python
# test/e2e/test_budget.py
BUD = {'phone': {'home': 500_000, 'start': 900_000, 'mid': 900_000, 'close': 500_000, 'calls': 250},
       'desktop': {'home': 1_500_000, 'start': 1_500_000, 'mid': 1_500_000, 'close': 1_500_000, 'calls': 400}}
for kind in ('phone', 'desktop'):
    for city in ('almaty', 'astana'):
        for v in ('home', 'start', 'mid', 'close'):
            m = draw_now(page)            # after set_view(page, v)
            check(m['tris'] <= BUD[kind][v], f'{kind} {city} {v}: {m["tris"]} tris')
            check(m['calls'] <= BUD[kind]['calls'], f'{kind} {city} {v}: {m["calls"]} calls')
# phone almaty home view
check(frame_ms(page) <= 580, 'phone overview frame ≤ 580 ms (SwiftShader)')
```

- [ ] **Step 5: Запустить и убедиться, что падает** — `bash test/e2e/run_all.sh test_budget` → FAIL: `phone almaty home: 4737694 tris`.
- [ ] **Step 6: Commit** — `git add test package.json package-lock.json .gitignore src/boot.js && git commit -m "Тестовый стенд и тест бюджета отрисовки"`

### Task 2: Математика уровней детализации (`src/lod.js`)

**Files:**
- Create: `src/lod.js`, `test/unit/lod.test.mjs`
- Modify: `build.mjs` (порядок частей: `core, lod, data, chunks, ground, engine, gesture, controls, ui, search, show, ai, boot`; отсутствующие пока файлы пропускаются)

**Interfaces:**
- Produces: `LOD = { CHUNK: 1500, BLOCK: 4, FAR_THR: 20, MINOR_MPP: 6, K: { high: 1.2, mid: 1.5, low: 2.5 } }`; `mppAt(dist, fov, hPx) → number`; `switchDist(mpp, fov, hPx) → number`; `prefixCount(szDesc: Float32Array, thr) → int`; `boxDist(px, py, pz, bb: [x0,y0,z0,x1,y1,z1]) → number`; `bldSize(area, h) → number`; `flatLevel(mpp, drapeMpp, satLens: bool) → 0|1|2|3` (0 главные, 1 +второстепенные, 2 +вода, 3 +зелень); `fadeRange(D) → [number, number]`.

- [ ] **Step 1: Написать тест**

```js
// test/unit/lod.test.mjs
const L = load(['lod.js'], ['LOD', 'mppAt', 'switchDist', 'prefixCount', 'boxDist', 'bldSize', 'flatLevel', 'fadeRange']);
test('mppAt: 60 km, fov 30°, 1477 px', () => assert.ok(Math.abs(L.mppAt(60000, Math.PI / 6, 1477) - 21.77) < 0.05));
test('switchDist inverts mppAt', () => assert.ok(Math.abs(L.switchDist(L.mppAt(9000, 0.5, 1266), 0.5, 1266) - 9000) < 1e-6));
test('prefixCount on a descending array', () => { const s = Float32Array.from([50, 30, 30, 12, 4]);
  assert.equal(L.prefixCount(s, 31), 1); assert.equal(L.prefixCount(s, 30), 3); assert.equal(L.prefixCount(s, 1), 5); assert.equal(L.prefixCount(s, 99), 0); });
test('boxDist: 0 inside, euclidean outside', () => { const bb = [0, 0, 0, 10, 10, 10];
  assert.equal(L.boxDist(5, 5, 5, bb), 0); assert.equal(L.boxDist(13, 14, 5, bb), 5); });
test('bldSize = max(√area, h)', () => { assert.equal(L.bldSize(1600, 12), 40); assert.equal(L.bldSize(100, 60), 60); });
test('flatLevel', () => { assert.equal(L.flatLevel(7, 8, false), 1); assert.equal(L.flatLevel(6.5, 8, false), 1); assert.equal(L.flatLevel(9, 8, false), 0);
  assert.equal(L.flatLevel(5, 8, false), 3); assert.equal(L.flatLevel(5, 8, true), 2); });
test('fadeRange', () => assert.deepEqual(L.fadeRange(1000), [600, 900]));
```

Правило `flatLevel`: `mpp ≥ max(MINOR_MPP, drapeMpp)` → 0; иначе `mpp ≥ drapeMpp` → 1; иначе `satLens ? 2 : 3`.

- [ ] **Step 2: Убедиться, что падает** — `npm run test:unit` → FAIL (файла нет).
- [ ] **Step 3: Реализовать `src/lod.js`** (чистые функции, без DOM и THREE; `prefixCount` — бинарный поиск).
- [ ] **Step 4: Тест проходит** — `npm run test:unit` → PASS.
- [ ] **Step 5: Commit** — `git commit -m "LOD: математика уровней детализации"`

### Task 3: Здания по чанкам, отсортированные по размеру (`src/chunks.js`)

**Files:**
- Create: `src/chunks.js`, `test/unit/chunks.test.mjs`
- Modify: `src/engine.js` (перенести `tileGeo`, `boxGeo`, `ribbonGeo`, `drapeGeo`, `BOXBASE` в `chunks.js`)

**Interfaces:**
- Consumes: `bldSize`, `LOD` (задача 2); `hT(x, z)`, `PAL_N` (engine.js, в тестах — заглушки `hT = () => 0`, `PAL_N = 64`); `G.at(x, z)` или `null`.
- Produces: `polyChunk(list, gx, gz, C, G) → { geo: BufferGeometry, sz: Float32Array, cum: Uint32Array, bb: Float32Array(6) } | null` — здания по убыванию `sz`, `cum[i]` = число индексов первых i зданий, `cum.length = sz.length + 1`; `boxChunk(list, C, G) → { geo: InstancedBufferGeometry, sz, bb } | null` — экземпляры по убыванию `sz`; `farPolys(tiles, boxes, ox, oz, C, G, thr = LOD.FAR_THR) → { geo, sz, cum, bb } | null` — только здания с `s ≥ thr`, коробки как 4-угольные призмы, Int16 от угла блока.

- [ ] **Step 1: Написать тест** (синтетические данные в единицах u = 0,5 м: здание 40×40 м h 12 м и 10×10 м h 6 м; коробки 8×8 м h 6 м и 30×10 м h 30 м)

```js
const M = load(['core.js', 'lod.js', 'chunks.js'], ['polyChunk', 'boxChunk', 'farPolys'], { window: { THREE: { ...THREE, earcut } }, hT: () => 0, PAL_N: 64 });
const C = { meta: { u: 0.5, tile: 1500 } };
const sq = (x, z, s, h) => [h * 10, 0, 1, 4, x, z, s, 0, 0, s, -s, 0];   // h dm, mh, 1 ring, 4 pts, deltas
test('polyChunk sorts by size and accumulates indices', () => {
  const r = M.polyChunk([{ tx: 0, tz: 0, a: [...sq(0, 0, 20, 6), ...sq(100, 100, 80, 12)] }], 0, 0, C, null);
  assert.deepEqual([...r.sz], [40, 10]); assert.equal(r.cum[0], 0); assert.equal(r.cum[1], 30); assert.equal(r.cum[2], 60);
  assert.equal(r.geo.index.count, 60); });
test('boxChunk sorts instances by size', () => {
  const r = M.boxChunk([{ tx: 0, tz: 0, a: [0, 0, 16, 16, 0, 60, 200, 200, 60, 20, 0, 300] }], C, null);
  assert.deepEqual([...r.sz].map(Math.round), [30, 8]); assert.equal(r.geo.instanceCount, 2); });
test('farPolys keeps only s ≥ 20 m', () => {
  const r = M.farPolys([{ tx: 0, tz: 0, a: [...sq(0, 0, 20, 6), ...sq(100, 100, 80, 12)] }], [{ tx: 0, tz: 0, a: [0, 0, 16, 16, 0, 60, 200, 200, 60, 20, 0, 300] }], 0, 0, C, null);
  assert.deepEqual([...r.sz].map(Math.round), [40, 30]); });
```

- [ ] **Step 2: Убедиться, что падает** — `npm run test:unit` → FAIL.
- [ ] **Step 3: Реализовать** — двухпроходная сборка: декодировать здания в записи `{off, s}`, отсортировать, выдать в порядке сортировки (тело треугольников — из нынешнего `tileGeo`). `sq()` в тесте — точная кодировка из `decodeCity`/`tileGeo`, сверить при реализации.
- [ ] **Step 4: Тесты проходят** — `npm run test:unit` → PASS.
- [ ] **Step 5: Commit** — `git commit -m "Здания по чанкам, отсортированные по размеру"`

### Task 4: Плоские слои по чанкам одним мешем (`src/chunks.js`)

**Files:**
- Modify: `src/chunks.js`, `test/unit/chunks.test.mjs`

**Interfaces:**
- Produces: `FLAT` — 18 классов `{ k, col, w, px, pr, lv }`: 0 трава, 1 парк, 2 лес (lv 3, pr 1–3); 3 вода (lv 2, pr 4); 4–8 реки по ширине [4, 10, 24, 50, 90] м, px [1,1; 1,5; 2,1; 2,6; 3] (lv 0, pr 5); 9–15 дороги класса c = 0…6, ширины [24, 18, 14, 11, 8, 5, 6], px [2,4; 2,1; 1,8; 1,5; 1,0; 0,65; 0,8] (lv 0 при c ≤ 3, иначе 1; pr = 12 − c); 16 ж/д, 17 трамвай (lv 0, pr 13), ширины [3,2; 2,2], px [1,1; 0,9]. `flatChunks(C) → Map<'tx,tz', { geo, lv: Uint32Array(4), bb }>` — атрибут `ex` (Int8×4: сдвиг x, z ×64, класс, 0), в буфере по возрастанию `lv`, `lv[i]` = индексы уровней ≤ i. `farFlat(list) → { geo, n, bb } | null` — склейка уровня 0 чанков блока.

- [ ] **Step 1: Написать тест** — синтетический город: главная дорога c 1 из (100, 50) в (3100, 50); второстепенная c 4 длиной 200 м; парк 100×100 м; озеро 50×50 м.

```js
const ring = (x, z, s) => Float32Array.from([x, z, x + s, z, x + s, z + s, x, z + s]);
const Csyn = { meta: { u: 0.5, tile: 1500 }, rails: [], rivers: [],
  roads: [{ c: 1, p: Float32Array.from([100, 50, 3100, 50]) }, { c: 4, p: Float32Array.from([200, 300, 400, 300]) }],
  water: [[ring(300, 300, 50)]], green: { park: [[ring(500, 500, 100)]], wood: [], grass: [] } };
test('flatChunks: chunks, levels, classes', () => {
  const F = M.flatChunks(Csyn);
  assert.deepEqual([...F.keys()].sort(), ['0,0', '1,0', '2,0']);
  for (const [, c] of F) for (let i = 1; i < 4; i++) assert.ok(c.lv[i] >= c.lv[i - 1]);
  const quads = [...F.values()].reduce((s, c) => s + c.lv[1], 0) / 6;
  assert.equal(quads, 50 + 4);                      // ceil(3000/60) + ceil(200/60)
  const c0 = F.get('0,0'); assert.ok(c0.lv[3] > c0.lv[2] && c0.lv[2] > c0.lv[1]);   // water then park
});
test('farFlat keeps only level 0', () => { const r = M.farFlat([...M.flatChunks(Csyn).values()]); assert.equal(r.n, 50 * 6); });
```

- [ ] **Step 2: Убедиться, что падает.**
- [ ] **Step 3: Реализовать** — куски лент (≤ 60 м) и треугольники драпировки (≤ 70 м) раскладываются в чанк по центру; затем по чанкам собираются буферы.
- [ ] **Step 4: Тесты проходят.**
- [ ] **Step 5: Commit** — `git commit -m "Плоские слои по чанкам с уровнями"`

### Task 5: Текстура земли (`src/ground.js`)

**Files:**
- Create: `src/ground.js`, `test/e2e/test_ground.py`

**Interfaces:**
- Produces: `buildGround(C, maxPx = 2048) → { tex: THREE.DataTexture (RGBA, mipmaps, LinearMipmapLinear), data: Uint8Array, bounds: [x0, z0, x1, z1], texel: number, W, H }` — оттенок R: трава 85, парк 170, лес 255; G/B — покрытие 0…255; A — улицы шириной max(ширина класса, 1,2 текселя). Хук: `UT.groundAt(x, z) → [r, g, b, a]`.

- [ ] **Step 1: Написать тест**

```python
# test/e2e/test_ground.py (phone, almaty)
g = await page.evaluate('UT.E.ground && {texel: UT.E.ground.texel, W: UT.E.ground.W, H: UT.E.ground.H}')
check(g and max(g['W'], g['H']) == 2048 and 12 <= g['texel'] <= 20, f'ground size {g}')
park = await page.evaluate('UT.groundAt(...UT.bigParkCentroid())')   # центроид крупнейшего парка
check(park[1] >= 200, f'park coverage {park}')
far = await page.evaluate('UT.groundAt(UT.E.ground.bounds[0] - 1000, UT.E.ground.bounds[1] - 1000)')
check(far == [0, 0, 0, 0], 'outside is empty')
road = await page.evaluate('UT.groundAt(...UT.majorRoadMid())')      # середина длинной главной дороги
check(road[3] > 0, 'road drawn in A')
```

- [ ] **Step 2: Убедиться, что падает.**
- [ ] **Step 3: Реализовать** — один `OffscreenCanvas`/`canvas`, слой за слоем в оттенках серого, `getImageData` → канал итогового массива; хуки `UT.groundAt`, `UT.bigParkCentroid`, `UT.majorRoadMid` в `boot.js`.
- [ ] **Step 4: Тест проходит** — `bash test/e2e/run_all.sh test_ground`.
- [ ] **Step 5: Commit** — `git commit -m "Текстура земли для дальнего плана"`

### Task 6: Сборка сцены из чанков, `applyLOD`, тени, уровни качества, старт на телефоне

**Files:**
- Modify: `src/engine.js`, `src/boot.js`
- Test: `test/e2e/test_budget.py` (из задачи 1), `test/e2e/test_lod.py`

**Interfaces:**
- Consumes: задачи 2–5.
- Produces: `E.chunks: Map<'tx,tz', { tx, tz, bb, poly, box, flat, block }>`; `E.blocks: { bx, bz, bb, chunks, far: { poly, flat } }[]`; `flatMat()` (массивы-униформы из `FLAT`, сдвиг глубины `gl_Position.z -= (3.0 + pr·3.0)·1.2e-7·gl_Position.w`, `depthWrite: true`); в `terrainMat()` униформы `uGround`, `uGB` (рамка), `uGF` (vec4 fade зелени/улиц), `uGreenOn`; `applyLOD()` в начале `draw()`; `E.lodStat = { near, far }`; `setTier('high'|'mid'|'low')`; `startView(ms)`; `scheduleShadow()` со счётчиком `E.stat.shadow`; `E.tier`; общий униформ `E.U.greenOn`. Хуки: `UT.maxFlatLevel() → 0…3` (наибольший уровень плоских слоёв в последнем кадре), `UT.panBy(dxPx, dyPx)` (сдвиг цели через `camState/setCam`; в задаче 9 — через контроллер), `UT.testZonesFile() → File` (GeoJSON из двух квадратов 3×3 км вокруг центра стартового вида). Границы районов: `polygonOffsetUnits −(3 + 16·3)`, контур выбора −(3 + 19·3).

- [ ] **Step 1: Написать тест слоёв и зон**

```python
# test/e2e/test_lod.py (phone, almaty)
await set_view(page, 'close'); await page.evaluate('UT.setLens("lst")'); await draw_now(page)
check(await page.evaluate('UT.E.U.greenOn.value') == 0, 'greens off in heat lens')
check(await page.evaluate('UT.maxFlatLevel()') == 2, 'drapes capped at water level')
await set_view(page, 'start'); s0 = await page.evaluate('UT.E.stat.shadow')
await page.evaluate('UT.panBy(30, 0)'); await page.evaluate('UT.step(16, 40)')
check(await page.evaluate('UT.E.stat.shadow') == s0, 'small pan does not recompute shadows')
await page.evaluate('UT.handleFile(UT.testZonesFile())')   # GeoJSON: 2 квадрата 3×3 км вокруг центра
await wait_rebuild(page)
check(await page.evaluate('UT.E.zones.length') == 2 and await page.evaluate('UT.E.chunks.size') > 0, 'zones rebuild chunks')
check(await page.evaluate('UT.E.tier') == 'mid' and await page.evaluate('UT.E.dpr') <= 1.5, 'phone tier')
await set_view(page, 'start'); st = await page.evaluate('UT.camState()')
check(abs(st['p'] - 0.95) < 0.03 and st['d'] < 25000, 'phone start view is close and tilted')
```

- [ ] **Step 2: Убедиться, что `test_lod` и `test_budget` падают.**
- [ ] **Step 3: Собрать сцену из чанков** — `buildScene` строит `E.chunks`/`E.blocks`, дальние меши блоков, текстуру земли; старые 3×3 группы и общие меши дорог/зелени убрать; рамки и `boundingSphere` из `bb`.
- [ ] **Step 4: Реализовать `applyLOD()`** — фрустум камеры; для блока `thr = K·mppAt(boxDist(cam, bb))`; `thr ≥ FAR_THR` → дальние меши (`drawRange` по `prefixCount`), иначе чанки: здания — `drawRange(0, cum[n])` / `instanceCount = n`, плоское — `drawRange(0, lv[flatLevel(...)])`; нулевой префикс → `visible = false`; `uGF` из `fadeRange(switchDist(...))`.
- [ ] **Step 5: Тени, качество, старт** — `scheduleShadow()` вместо `fitShadow` в `onIdle`; `setTier` по устройству (телефон → `mid`), понижение по медиане 20 кадров > 28 мс; `startView()` на телефоне: центр — средневзвешенный по числу зданий центроид районов, наклон 0,95 рад, расстояние ≈ 45% размера района города; `homeView` — весь город.
- [ ] **Step 6: Тесты проходят** — `bash test/e2e/run_all.sh test_budget test_lod test_ground` → PASS; скриншоты общего/стартового/близкого вида всех слоёв в `test/shots/` просмотреть: улицы и зелень издалека на месте, на стыке уровней нет мерцания.
- [ ] **Step 7: Commit** — `git commit -m "Уровни детализации: чанки, дальние блоки, текстура земли, тени, качество"`

### Task 7: Загрузка кусками, ближнее — первым

**Files:**
- Modify: `src/chunks.js` (`buildChunks`), `src/engine.js` (`buildScene`)
- Create: `test/e2e/test_load.py`

**Interfaces:**
- Produces: `buildChunks(C, G, focus: [x, z], seq: number, onStep) → Promise<{ chunks, blocks } | null>` — порядок: текстура земли, дальние блоки, чанки по расстоянию от `focus`; уступает кадр, когда кусок > 8 мс; возвращает `null`, если `seq !== LOADSEQ`.

- [ ] **Step 1: Написать тест**

```python
# test/e2e/test_load.py (phone)
await page.evaluate("UT.switchCity('astana')"); await wait_city(page, 'astana')
await page.evaluate('window.__perf.long.length = 0'); await page.evaluate("UT.switchCity('almaty')"); await wait_city(page, 'almaty')
lt = await page.evaluate('window.__perf.long'); check(max([d for _, d in lt] or [0]) <= 120, f'long task {lt}')
await page.evaluate("UT.switchCity('astana')"); await page.wait_for_timeout(150); await page.evaluate("UT.switchCity('karaganda')")
await wait_city(page, 'karaganda')
check(await page.evaluate("UT.E.scene.children.filter(o => o.userData.city).length") == 1, 'one city group on scene')
check(await page.evaluate("UT.E.C.meta.id") == 'karaganda', 'last city wins')
```

- [ ] **Step 2: Убедиться, что падает.**
- [ ] **Step 3: Реализовать** — разбить `flatChunks`/здания на шаги-генераторы с проверкой бюджета 8 мс; `userData.city = id` у группы города; проверка `seq` после каждого уступа.
- [ ] **Step 4: Тест проходит.**
- [ ] **Step 5: Commit** — `git commit -m "Загрузка кусками, ближние чанки первыми"`

### Task 8: Математика жестов (`src/gesture.js`)

**Files:**
- Create: `src/gesture.js`, `test/unit/gesture.test.mjs`

**Interfaces:**
- Produces: `GEST = { DECIDE_PX: 12, TILT_DIST: 0.05, TILT_ANG: 5°, NOTCH: 1.3, DBL_MS: 300, DBL_PX: 25, D_MIN: 40, D_MAX: 75000, P_NEAR: 77°, P_FAR: 57°, CAM_MIN: 15 }` (углы в радианах); `classifyTwo(a: [[x,y],[x,y]], b) → 'tilt'|'pinch'|null`; `pinchDelta(a, b) → { scale, rot, cx, cy, dx, dy }` (`scale` = старое/новое расстояние между пальцами — множитель дистанции камеры); `wheelScale(deltaY, deltaMode, ctrlKey) → number` (множитель дистанции); `tiltLimit(d) → rad` (P_NEAR при d ≤ 1000, P_FAR при d ≥ 30000, линейно по log d между).

- [ ] **Step 1: Написать тест**

```js
const G = load(['gesture.js'], ['GEST', 'classifyTwo', 'pinchDelta', 'wheelScale', 'tiltLimit']);
test('two fingers up together → tilt', () => assert.equal(G.classifyTwo([[100, 400], [260, 400]], [[101, 370], [261, 371]]), 'tilt'));
test('spread → pinch', () => assert.equal(G.classifyTwo([[150, 400], [250, 400]], [[120, 405], [290, 395]]), 'pinch'));
test('twist → pinch', () => assert.equal(G.classifyTwo([[150, 400], [250, 400]], [[152, 385], [248, 415]]), 'pinch'));
test('under 12 px → undecided', () => assert.equal(G.classifyTwo([[150, 400], [250, 400]], [[150, 395], [250, 395]]), null));
test('pinchDelta', () => { const r = G.pinchDelta([[100, 0], [200, 0]], [[50, 10], [250, 10]]);
  assert.equal(r.scale, 0.5); assert.equal(r.rot, 0); assert.equal(r.dy, 10); });
test('wheel notch ×1.3', () => { assert.equal(G.wheelScale(100, 0, false), 1.3); assert.ok(Math.abs(G.wheelScale(-100, 0, false) - 1 / 1.3) < 1e-12); });
test('trackpad pinch', () => assert.ok(Math.abs(G.wheelScale(-10, 0, true) - Math.exp(-0.1)) < 1e-12));
test('tiltLimit', () => { assert.ok(Math.abs(G.tiltLimit(500) - 77 * Math.PI / 180) < 1e-9); assert.ok(Math.abs(G.tiltLimit(50000) - 57 * Math.PI / 180) < 1e-9); });
```

Для `wheelScale` при `deltaMode = 1` строки переводятся в пиксели ×33; множитель = NOTCH^(deltaY/100).

- [ ] **Step 2: Убедиться, что падает.**
- [ ] **Step 3: Реализовать `src/gesture.js`.**
- [ ] **Step 4: Тесты проходят.**
- [ ] **Step 5: Commit** — `git commit -m "Математика жестов"`

### Task 9: Контроллер камеры вместо MapControls (`src/controls.js`)

**Files:**
- Create: `src/controls.js`, `test/e2e/test_gestures.py`
- Modify: `src/engine.js` (`initEngine`, `bindPointer` — только тап/наведение), `src/style.css` (`.lb{pointer-events:none}`), `build.mjs` (убрать аддон MapControls)

**Interfaces:**
- Consumes: задача 8; `camState()`, `setCam(s)`, `groundAt(cx, cy)`, `hT`, `clock()`, `homeView`.
- Produces: `class MapCtl(cam, el)` с полями `target`, `minDistance = 40`, `maxDistance = 75000`, `autoRotate`, `autoRotateSpeed`, `enabled`, методами `update() → bool`, `addEventListener('start'|'change', fn)`, `zoomAt(cx, cy, k, ms)`, `panBy(dxPx, dyPx)`. Хук `UT.panBy` теперь через контроллер; `UT.view('mountain')` — цель в самой высокой точке рельефа внутри района города. Помощники стенда: `cam(page)`, `pinch(cdp, c, r0, r1, drift=(0, 0))`, `twist(cdp, c, r, deg)`, `two_drag(cdp, c, dy)`, `double_tap(cdp, pt)`, `one_drag(cdp, a, b)`, `label_center(page)` — 12 шагов `Input.dispatchTouchEvent`, затем `UT.step(16, 40)`. Состояние камеры — только через `camState/setCam`; доводка и инерция по `clock()` (детерминированы в ручном режиме).

- [ ] **Step 1: Написать тест** (касания через CDP `Input.dispatchTouchEvent`, 12 шагов движения, затем `UT.step(16, 40)`; колесо через `page.mouse.wheel` на ноутбуке)

```python
# телефон, Алматы, вид 'start'; cam(page) → {'d','p','a','x','z','y','ground'} (p, a в градусах; ground = hT под камерой)
s0 = await cam(page)
await pinch(cdp, c=(195, 420), r0=60, r1=150, drift=(40, 30))        # раздвинуть, середина уезжает на 50 px
s1 = await cam(page)
check(s1['d'] <= s0['d'] * 0.7 and abs(s1['p'] - s0['p']) < 1 and abs(s1['a'] - s0['a']) < 1, 'pinch only zooms')
await twist(cdp, c=(195, 420), r=90, deg=30); s2 = await cam(page)
check(abs(abs(s2['a'] - s1['a']) - 30) < 3 and abs(s2['d'] / s1['d'] - 1) < 0.05, 'twist rotates')
await two_drag(cdp, c=(195, 500), dy=-100); s3 = await cam(page)
check(s3['p'] - s2['p'] > 5 and abs(s3['d'] / s2['d'] - 1) < 0.05, 'two-finger drag tilts')
lb = await label_center(page); await pinch(cdp, c=lb, r0=40, r1=110); s4 = await cam(page)
check(s4['d'] < s3['d'] * 0.8, 'pinch started on a label works')
await double_tap(cdp, (195, 420)); s5 = await cam(page)
check(abs(s5['d'] / s4['d'] - 0.5) < 0.05, 'double tap zooms ×2')
await one_drag(cdp, (195, 420), (195, 520)); s6 = await cam(page)
check(math.hypot(s6['x'] - s5['x'], s6['z'] - s5['z']) > 1 and abs(s6['p'] - s5['p']) < 0.1, 'one finger pans')
# ноутбук, Алматы
d0 = (await cam(page))['d']; await page.mouse.move(720, 450); await page.mouse.wheel(0, -100); await page.evaluate('UT.step(16, 20)')
check(abs((await cam(page))['d'] / d0 - 1 / 1.3) < 0.02, 'wheel notch ×1.3')
await set_view(page, 'mountain')
for _ in range(80): await page.mouse.wheel(0, -100); await page.evaluate('UT.step(16, 2)')
c = await cam(page); check(c['d'] >= 40 and c['y'] >= c['ground'] + 15 - 0.01, 'zoom-in limit stays above terrain')
for _ in range(80): await page.mouse.wheel(0, 100); await page.evaluate('UT.step(16, 2)')
c = await cam(page); check(c['d'] <= 75000 and c['p'] <= 57.5 and all(math.isfinite(v) for v in c.values()), 'zoom-out and tilt limits')
```

- [ ] **Step 2: Убедиться, что падает** (с `MapControls` щипок крутит, колесо даёт 6%).
- [ ] **Step 3: Реализовать `MapCtl`** — один палец/левая кнопка: перетаскивание «за землю» + инерция; два пальца: `classifyTwo` → `pinch` (масштаб, поворот и сдвиг вокруг точки между пальцами) или `tilt`; двойной тап/клик → `zoomAt(..., 0.5, 280)`; тап двумя пальцами → ×2; колесо → `wheelScale` с доводкой ≈120 мс к курсору; правая кнопка/Ctrl → поворот и наклон; клавиши: стрелки, +/−, Q/E, H; пределы из `GEST` и `tiltLimit`.
- [ ] **Step 4: Тест проходит** — `bash test/e2e/run_all.sh test_gestures`; `test_budget` не сломан.
- [ ] **Step 5: Commit** — `git commit -m "Жесты как в картах: свой контроллер камеры"`

### Task 10: Вёрстка телефона и ноутбука

**Files:**
- Modify: `src/index.html`, `src/style.css`, `src/ui.js`, `src/core.js` (`inkFor`, `lensInk`), `src/boot.js` (действия `north`, `panel`, `search`, `show`)
- Create: `test/e2e/test_layout.py`, `test/unit/ink.test.mjs`

**Interfaces:**
- Produces: `contrast(a, b) → number` (WCAG); `inkFor(hex, bg = '#FFFFFF', min = 4.5) → hex` (затемняет цвет, пока контраст < min); `lensInk(k, d) → hex`; разметка: `#top` (одна строка: логотип, `#cityBtn`, `#bSearch`, `#bShow` (только ≥ 760 px), `#bAsk`, `#bLang`); `#lens` — 5 кнопок «иконка + подпись»; `#peek` — строка свёрнутой шторки; `#mapbtns`: `north`, `tilt`, `home` (+ `zin`, `zout`, `orbit` на ноутбуке); `body.panel-min` — свёрнутая левая панель.

- [ ] **Step 1: Написать тесты**

```js
test('inkFor reaches 4.5:1 on white', () => { const I = load(['core.js'], ['inkFor', 'contrast'], { window: {} });
  for (const c of ['#E9C46A', '#5BA89C', '#D9826A', '#9FC4D8']) assert.ok(I.contrast(I.inkFor(c), '#FFFFFF') >= 4.5); });
```

```python
# test/e2e/test_layout.py — телефон 390×844, затем 844×390, затем ноутбук 1440×900
check(rect('#top')['height'] <= 64, 'one-row header')
for b in rects('#lens [role=tab]'): check(b['left'] >= 0 and b['right'] <= vw and b['width'] >= 60, 'all five lenses visible')
check(rect('#panel')['visible_height'] <= 96, 'sheet peek is one row')
await page.evaluate("UT.setSheet('half')"); check(style('#mapbtns', 'visibility') == 'hidden', 'map buttons hide under the sheet')
for l in rects('.lb:not(.hid)'): check(l['top'] >= rect('#top')['bottom'], 'labels below header')
for n in labels_ink(): check(n['contrast'] >= 4.5, 'label number contrast')
check(px(style('.lg', 'font-size')) >= 13, 'legend 13 px')
# 844×390: header and lens dock still fit, budget still holds (draw_now ≤ 900k / 250)
# desktop: click [data-act=panel] → body.panel-min and rect('#panel').width <= 72; [data-act=north] present
```

- [ ] **Step 2: Убедиться, что падают.**
- [ ] **Step 3: Реализовать** — разметка и стили по схеме спецификации; `updOff()` считает отступы от новой шапки, панели слоёв и строки шторки; кнопка `north` поворачивает к a = 0 (`flyTo`), иконка компаса вращается по азимуту; большое число в карточке района и цифры на подписях — `lensInk`; подписи не выше нижнего края `#top`.
- [ ] **Step 4: Тесты проходят; скриншоты телефона и ноутбука просмотреть.**
- [ ] **Step 5: Commit** — `git commit -m "Вёрстка: карта на весь экран телефона, слои с иконками, компас"`

### Task 11: Названия улиц (`pipeline/names.py`)

**Files:**
- Create: `pipeline/names.py`, `test/pipeline/test_names.py`, `data/<город>_names.json` ×7

**Interfaces:**
- Produces: `data/<город>_names.json` = `{ "v": 1, "streets": [[ru, en, kk, [x0, z0, x1, z1], [x, z, dx, dz, …]]] }` — метры в системе города (`extract.Proj(meta.lat, meta.lon)` из `data/<город>.json`), линия упрощена (допуск подобрать под ≤ 150 КБ), дельта-кодирование целыми метрами. CLI: `python3 names.py <город|all> [ovt] [../data]`.

- [ ] **Step 1: Написать тест**

```python
for c in CITIES:
    p = f'data/{c}_names.json'; check(os.path.getsize(p) <= 150 * 1024, f'{c} size')
    j = json.load(open(p)); check(j['v'] == 1 and len(j['streets']) > 50, f'{c} streets')
    bb = city_bbox(c); check(all(inside(s[3], bb) for s in j['streets']), f'{c} bbox in city frame')
check(any('Абая' in s[0] for s in load('almaty')['streets']), 'Almaty has Abay avenue')
```

- [ ] **Step 2: Убедиться, что падает.**
- [ ] **Step 3: Реализовать** — сегменты `subtype == 'road'` с `names.primary` внутри района города; группировка по нормализованному названию; слияние линий, упрощение, обрезка до рамки.
- [ ] **Step 4: Тест проходит** — `python3 test/pipeline/test_names.py`.
- [ ] **Step 5: Commit** — `git add pipeline/names.py test/pipeline data/*_names.json && git commit -m "Названия улиц для поиска"`

### Task 12: Поиск (`src/search.js`)

**Files:**
- Create: `src/search.js`, `test/unit/search.test.mjs`, `test/e2e/test_search.py`
- Modify: `src/data.js` (`fetchNames(id) → Promise<object>`, кэш по городу), `src/style.css`, `src/boot.js`

**Interfaces:**
- Produces: `normName(s) → string` (нижний регистр, ё→е, без пунктуации и слов «улица», «ул», «проспект», «пр», «переулок», «пер», «бульвар», «шоссе», «микрорайон», «мкр», «көшесі», «даңғылы»); `buildIndex(ds, names) → Entry[]` (`{ t: 'd'|'s', i?, name, k1, k2, bb?, line? }`, `k2` — латиницей через `translit`); `query(idx, q, n = 8) → Entry[]` (районы раньше улиц; начало слова раньше подстроки; латинский запрос ищет по `k2`); UI: `openSearch()`, `closeSearch()`, `pickResult(e)`, `highlightStreet(line, ms = 6000)`; хуки `UT.search(q) → Entry[]`, `UT.lastPick` (последний выбранный результат), `UT.camInBox(bb, margin) → bool`.

- [ ] **Step 1: Написать тесты**

```js
const Sx = load(['core.js', 'search.js'], ['normName', 'buildIndex', 'query'], { window: {} });
test('normName', () => { assert.equal(Sx.normName('Проспект  Абая'), 'абая'); assert.equal(Sx.normName('ул. Тёплая'), 'теплая'); });
const idx = Sx.buildIndex([{ i: 0, ru: 'Алмалинский район', label: 'Алмалинский' }],
  { streets: [['проспект Абая', 'Abay Avenue', '', [0, 0, 10, 10], [0, 0, 10, 10]], ['улица Бабаева', '', '', [0, 0, 1, 1], [0, 0, 1, 1]]] });
test('word prefix before substring', () => assert.equal(Sx.query(idx, 'аба')[0].name, 'проспект Абая'));
test('district first', () => assert.equal(Sx.query(idx, 'ал')[0].t, 'd'));
test('latin finds cyrillic', () => assert.equal(Sx.query(idx, 'abaya')[0].name, 'проспект Абая'));
```

```python
# test/e2e/test_search.py (phone, almaty)
await page.click('#bSearch'); await page.keyboard.type('абая'); await page.keyboard.press('Enter'); await page.evaluate('UT.step(16, 120)')
check(await page.evaluate('UT.camInBox(UT.lastPick.bb, 200)'), 'camera over the street')
check(await page.evaluate('!!UT.E.hl'), 'street highlighted')
await page.evaluate('UT.step(100, 70)'); check(await page.evaluate('!UT.E.hl'), 'highlight gone after 6 s')
```

- [ ] **Step 2: Убедиться, что падают.**
- [ ] **Step 3: Реализовать** — поле поверх шапки на телефоне, выпадающий список на ноутбуке; ↑/↓/Enter/Esc; группы «Районы», «Улицы»; район → `selectD(i)`; улица → облёт к рамке (наклон 0,9) и лента `COL.sel` шириной 9 м поверх плоских слоёв.
- [ ] **Step 4: Тесты проходят.**
- [ ] **Step 5: Commit** — `git commit -m "Поиск районов и улиц"`

### Task 13: Режим показа (`src/show.js`)

**Files:**
- Create: `src/show.js`, `test/unit/show.test.mjs`, `test/e2e/test_show.py`
- Modify: `src/index.html` (`#show`), `src/style.css` (`body.show-on`), `src/boot.js`

**Interfaces:**
- Consumes: `flyDistrict(i, ms)`, `homeView(ms)`, `selectD`, `unselect`, `orbit(on)`, `diagnose(d)`, `PROB`, `rankMeasures(i)`, `lensInk`.
- Produces: `showSteps(ds) → ({ t: 'intro' } | { t: 'd', i } | { t: 'final' })[]`; `startShow()`, `stopShow()`, `showGo(n)`, `showNext()`, `showPrev()`, `showPause()`; хуки `UT.startShow`, `UT.showState() → { on, n, paused }`.

- [ ] **Step 1: Написать тесты**

```js
const Sh = load(['show.js'], ['showSteps']);
test('intro, best to worst, final', () => assert.deepEqual(Sh.showSteps([{ i: 0, idx: 40 }, { i: 1, idx: 80 }, { i: 2, idx: 60 }]),
  [{ t: 'intro' }, { t: 'd', i: 1 }, { t: 'd', i: 2 }, { t: 'd', i: 0 }, { t: 'final' }]));
```

```python
await page.evaluate('UT.startShow()'); await page.evaluate('UT.step(16, 200)')
check(await page.evaluate("document.body.classList.contains('show-on')"), 'show on')
await page.keyboard.press('ArrowRight'); await page.evaluate('UT.step(16, 200)')
check(await page.evaluate('UT.showState().n') == 1 and await page.evaluate('UT.S.sel') == best_i, 'best district first')
await page.keyboard.press('p'); check(await page.evaluate('UT.showState().paused'), 'pause')
await page.evaluate('UT.step(100, 100)'); check(await page.evaluate('UT.showState().n') == 1, 'paused: no auto-advance')
await page.keyboard.press('Escape'); check(not await page.evaluate("document.body.classList.contains('show-on')"), 'exit')
```

- [ ] **Step 2: Убедиться, что падают.**
- [ ] **Step 3: Реализовать** — карточка: название (48 px на ноутбуке, 32 px на телефоне), индекс цветом `lensInk`, место, главная проблема (`PROB[diagnose(d)[0].k].n()`) и лучшая мера (`rankMeasures(i)[0]`); облёт `flyDistrict(i, 2500)` + `orbit` со скоростью 0,25; автопереход 8 с; тапы по половинам экрана; кнопка `#bShow` и пункт в меню телефона.
- [ ] **Step 4: Тесты проходят.**
- [ ] **Step 5: Commit** — `git commit -m "Режим показа для защиты"`

### Task 14: Итоговая проверка и выдача

**Files:**
- Modify: `index.html` (сборка `node build.mjs --root`), `README.md` (жесты, поиск, показ, тесты)

- [ ] **Step 1: Полный прогон** — `npm run test:unit && bash test/e2e/run_all.sh && python3 test/pipeline/test_names.py` → всё PASS.
- [ ] **Step 2: Визуальная проверка** — скриншоты телефона и ноутбука: все слои, общий/стартовый/близкий виды, поиск, показ; проверить, что издалека видны улицы и зелень, нет мерцания на стыках.
- [ ] **Step 3: Проверка в просмотрщике Claude** (навык artifact-emulator): страница стартует, 2D-вариант работает без WebGL.
- [ ] **Step 4: Обновить артефакт Claude** (`publish_files`, режим `replace`, те же возможности).
- [ ] **Step 5: Commit** — `git add -A && git commit -m "UrbanTwin 3: скорость, жесты, телефон, поиск, показ"`; пуш на GitHub — после согласия пользователя.
