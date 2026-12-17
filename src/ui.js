// ============ UI: panels, lens bar, sheet, welcome, uploads, report ============
const IC = {
  chev: 'M6 9l6 6 6-6', back: 'M15 5l-7 7 7 7', close: 'M6 6l12 12M18 6L6 18', send: 'M5 12h13M13 6l6 6-6 6',
  plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', home: 'M3 11l9-7 9 7M6 9.5V20h12V9.5', tilt: 'M12 3l9 5-9 5-9-5 9-5zM3 13l9 5 9-5',
  ask: 'M4 5h16v11H10l-5 4v-4H4z', up: 'M12 15V4M7 9l5-5 5 5M4 20h16', down: 'M12 4v11M7 10l5 5 5-5M4 20h16',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1', cam: 'M3 8h4l2-3h6l2 3h4v12H3zM12 17a3.5 3.5 0 100-7 3.5 3.5 0 000 7z', reset: 'M4 4v6h6M20 12a8 8 0 10-2.3 5.7'
};
const ico = (k, c = '') => `<svg class="i ${c}" viewBox="0 0 24 24" aria-hidden="true"><path d="${IC[k]}"/></svg>`;
const SRC = { osm: () => L('карта', 'map'), sat: () => L('спутник', 'satellite'), model: () => L('модель', 'model'), csv: () => L('ваш файл', 'your file'), live: () => 'LIVE' };
const ROLES = [
  { k: 'res', n: () => L('Житель', 'Resident'), d: () => L('Чем я дышу и где летом прохладнее', 'What I breathe and where summer is cooler'), lens: 'pm', tab: 'city' },
  { k: 'stu', n: () => L('Школьник или студент', 'Student'), d: () => L('Как устроен город и откуда берётся смог', 'How the city works and where smog comes from'), lens: 'idx', tab: 'city' },
  { k: 'pro', n: () => L('Специалист акимата', 'City official'), d: () => L('Где проблемы и какие меры дадут эффект', 'Where the problems are and what pays off'), lens: 'idx', tab: 'rank' },
  { k: 'rsh', n: () => L('Исследователь', 'Researcher'), d: () => L('Данные, связи и методика расчёта', 'Data, correlations and method'), lens: 'lst', tab: 'ana' }
];
const LENS_HINT = {
  idx: () => L('Индекс от 0 до 100 из пяти показателей: воздух, зелень, жара, транспорт и застройка. Чем выше, тем комфортнее район по сравнению с остальными.', 'An index from 0 to 100 built from five indicators: air, greenery, heat, transit and built-up land. Higher means more comfortable than the other districts.'),
  pm: () => L('Оценка среднегодового PM2.5. Выше там, где больше частных домов с печным отоплением и промзон.', 'Estimated annual PM2.5. Higher where there are more stove-heated private houses and industrial zones.'),
  lst: () => L('Температура поверхности по снимкам Landsat 8 и 9, июнь–август 2025. Карта показывает каждые 50 метров: греют крыши, асфальт и промзоны, остужают парки, вода и предгорья.', 'Land surface temperature from Landsat 8 and 9, June–August 2025, every 50 metres: roofs, asphalt and industry heat up, parks, water and foothills stay cool.'),
  green: () => L('Доля площади с живой растительностью (NDVI выше 0,4) по снимкам Landsat за лето 2025. Учитывает и деревья во дворах, которых нет на карте.', 'Share of land with live vegetation (NDVI above 0.4) on Landsat images of summer 2025, including courtyard trees missing from maps.'),
  transit: () => L('Доля застройки в 400 метрах пешком от остановки. Остановки показаны синими точками.', 'Share of buildings within a 400 m walk of a stop. Stops are shown as blue dots.')
};
const LENS_ENDS = { idx: () => [L('ниже', 'lower'), L('выше', 'higher')], pm: () => [L('чище', 'cleaner'), L('грязнее', 'dirtier')], lst: () => [L('прохладнее', 'cooler'), L('жарче', 'hotter')], green: () => [L('меньше', 'less'), L('больше', 'more')], transit: () => [L('хуже', 'worse'), L('лучше', 'better')] };

// ---------------- small helpers ----------------
let TT = 0;
function toast(msg, ms = 3600) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(TT); TT = setTimeout(() => t.classList.remove('on'), ms); }
function tipShow(html, x, y) { const t = $('#tip'); t.innerHTML = html; t.hidden = false; moveTip(x, y); }
function moveTip(x, y) { const t = $('#tip'); if (t.hidden) return; t.style.transform = `translate(${Math.round(Math.min(x + 14, innerWidth - t.offsetWidth - 8))}px,${Math.round(y + 16)}px)`; }
function tipHide() { $('#tip').hidden = true; }
let OFF = { l: 0, r: 0, t: 0, b: 0 };
function panelOffset() { return OFF; }
// screen margins the map keeps clear of: header on top; on phones the layer dock and the sheet below
function updOff() {
  const root = document.documentElement.style, dock = $('#lens').offsetHeight || 60;
  if (document.body.classList.contains('show-on')) {
    // presentation: only the caption card covers the map (bottom on phones, bottom-left on laptops)
    const c = $('#show .shc'), r = c ? c.getBoundingClientRect() : null;
    OFF = { l: 0, r: 0, t: 0, b: 0 };
    if (r && isPhone()) OFF.b = innerHeight - r.top + 12; else if (r) OFF.l = r.right + 16;
    root.setProperty('--sheet', '0px');
    return;
  }
  root.setProperty('--dock', dock + 'px');
  if (isPhone()) {
    const top = ($('#top').offsetHeight || 56) + 6;
    root.setProperty('--top', top + 'px');
    document.body.classList.toggle('sheet-up', S.sheet !== 'peek');
    document.body.classList.toggle('sheet-full', S.sheet === 'full');
    OFF = { l: 0, r: 0, t: top, b: sheetPx() + dock + 16 };
  } else {
    const p = $('#panel').getBoundingClientRect();
    OFF = { l: p.right + 8, r: S.chatOpen ? $('#chat').offsetWidth + 28 : 64, t: ($('#top').offsetHeight || 64) + 6, b: dock + 26 };
  }
  root.setProperty('--sheet', (isPhone() ? sheetPx() : 0) + 'px');
}
const PEEK = 88;
function sheetPx() { const s = S.sheet, top = OFF.t || 70; return s === 'peek' ? PEEK : s === 'half' ? Math.round(innerHeight * 0.5) : innerHeight - top; }
function setSheet(s) {
  S.sheet = s;
  const p = $('#panel');
  p.dataset.sheet = s;
  p.style.transform = '';
  updOff();
  if (E.ok) requestRender();
}

// ---------------- top bar & city menu ----------------
function renderTop() {
  $('#cityName').textContent = cn(cityById(S.city));
  $('#bLang').textContent = S.lang === 'ru' ? 'EN' : 'RU';
  $('#bLang').setAttribute('aria-label', L('Switch to English', 'Переключить на русский'));
  $('#askTxt').textContent = L('Спросить ИИ', 'Ask AI');
  $('#bAsk').setAttribute('aria-label', L('Спросить ИИ', 'Ask AI'));
  $('#searchTxt').textContent = L('Поиск', 'Search');
  $('#bSearch').setAttribute('aria-label', L('Найти район или улицу', 'Find a district or street'));
  $('#bSearch').hidden = typeof openSearch !== 'function';
  $('#showTxt').textContent = L('Показ', 'Present');
  $('#bShow').setAttribute('aria-label', L('Режим показа', 'Presentation mode'));
  $('#bShow').hidden = typeof startShow !== 'function';
  $('.pmin').setAttribute('aria-label', document.body.classList.contains('panel-min') ? L('Развернуть панель', 'Expand the panel') : L('Свернуть панель', 'Collapse the panel'));
  $('#bNorth').setAttribute('aria-label', L('Повернуть карту на север', 'Turn the map to north'));
  $('#cityBtn').setAttribute('aria-label', L('Выбрать город', 'Choose a city') + ': ' + cn(cityById(S.city)));
  document.documentElement.lang = S.lang;
}
function renderCityMenu() {
  $('#cityMenu').innerHTML = CITIES.map(c => `<button type="button" role="option" aria-selected="${c.id === S.city}" data-act="city:${c.id}">${esc(cn(c))}</button>`).join('')
    + (isPhone() && typeof startShow === 'function' ? `<button type="button" class="mshow" data-act="show">${L('Режим показа', 'Presentation mode')}</button>` : '');
}
function toggleCityMenu(on) {
  const m = $('#cityMenu'), open = on == null ? m.hidden : on;
  if (open) renderCityMenu();
  m.hidden = !open;
  $('#cityBtn').setAttribute('aria-expanded', String(open));
}

// ---------------- lens bar with legend ----------------
const LENS_IC = {
  idx: 'M4 16a8 8 0 0 1 16 0M12 16l4.5-5',
  pm: 'M3 9h10a3 3 0 1 0-3-3M3 13h14a3 3 0 1 1-3 3M3 17h6',
  lst: 'M10 14.5V5a2 2 0 1 1 4 0v9.5a4 4 0 1 1-4 0zM12 11v6',
  green: 'M5 19C5 10 11 5 19 5c0 8-5 14-14 14zM5 19l7-7',
  transit: 'M7 4h10a2 2 0 0 1 2 2v10H5V6a2 2 0 0 1 2-2zM5 11h14M8 19v-3M16 19v-3'
};
function renderLens() {
  const k = S.lens;
  const btns = LENS.map(l => `<button type="button" role="tab" aria-selected="${l.k === k}" data-act="lens:${l.k}"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${LENS_IC[l.k]}"/></svg><span>${l.n()}</span></button>`).join('');
  $('#lens').innerHTML = `<div class="lbox"><div class="seg" role="tablist" aria-label="${L('Что показать на карте', 'What to show on the map')}">${btns}</div>${CITY ? legendHTML(k) : ''}</div>`;
  renderPeek();
}
// phone sheet, folded: the legend and one line about the city or the chosen district
function renderPeek() {
  const el = $('#peek');
  if (!el || !CITY) { if (el) el.innerHTML = ''; return; }
  const k = S.lens, d = S.sel >= 0 ? CITY.ds[S.sel] : null, n = CITY.ds.length;
  const sum = d
    ? `<b class="pn">${esc(dl(d))}</b><span class="pv" style="color:${lensInk(k, d)}">${esc(lensFmt(k, lensVal(k, d)))}</span><span class="pr">${k === 'idx' ? L(`${rankOf(S.sel)}-е место из ${n}`, `#${rankOf(S.sel)} of ${n}`) : esc(MET[k] ? MET[k].n() : '')}</span>`
    : `<b class="pn">${esc(cn(cityById(S.city)))}</b><span class="pr">${CITY.zones ? L(`${n} ${plural(n, 'зона', 'зоны', 'зон')}`, `${n} zones`) : L(`${n} ${plural(n, 'район', 'района', 'районов')}`, `${n} districts`)}</span>`;
  el.innerHTML = `${legendHTML(k)}<button type="button" class="sum" data-act="sheet" aria-label="${L('Открыть карточку', 'Open the card')}">${sum}<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 15l6-6 6 6"/></svg></button>`;
}
function legendHTML(k) {
  let st = RAMP[k].map(s => `${s[1]} ${s[0] * 100}%`).join(',');
  let [a, b] = LENS_ENDS[k]();
  let lo, hi;
  const sat = CITY.C && CITY.C.sat;
  if (k === 'lst' && sat && CITY.lstMean != null) { const A = CITY.lstSpan || 6; lo = nf(CITY.lstMean - A, 0) + '°'; hi = nf(CITY.lstMean + A, 0) + '°'; }
  else if (k === 'green' && sat) { lo = ''; hi = ''; a = L('нет зелени', 'bare'); b = L('густая зелень', 'dense green'); }
  else if (k === 'idx') { const v = CITY.ds.map(d => d.idx); lo = nf(Math.min(...v), 0); hi = nf(Math.max(...v), 0); }
  else if (k === 'lst') { const [x, y] = CITY.bounds.lst, m = Math.max(Math.abs(x), Math.abs(y), 0.5); lo = sg(-m, 1) + '°'; hi = sg(m, 1) + '°'; }
  else { const [x, y] = CITY.bounds[k]; lo = nf(x, MET[k].d); hi = nf(y, MET[k].d) + (MET[k].u() === '%' ? '%' : ''); }
  return `<div class="lg" aria-hidden="true"><span>${a}<b>${lo}</b></span><i style="background:linear-gradient(90deg,${st})"></i><span><b>${hi}</b>${b}</span></div>`;
}

// ---------------- panel ----------------
const TABS = [
  { k: 'city', n: () => (S.sel >= 0 ? L('Район', 'District') : L('Город', 'City')) },
  { k: 'rank', n: () => L('Рейтинг', 'Ranking') },
  { k: 'ana', n: () => L('Анализ', 'Analysis') },
  { k: 'data', n: () => L('Данные', 'Data') }
];
function renderTabs() {
  $('#tabs').innerHTML = TABS.map(t => `<button type="button" role="tab" aria-selected="${S.tab === t.k}" data-act="tab:${t.k}">${t.n()}</button>`).join('');
}
function renderPanel() {
  renderTabs();
  const b = $('#pbody');
  if (!CITY) { b.innerHTML = `<p class="mu">${L('Загружаю карту…', 'Loading the map…')}</p>`; return; }
  const v = S.tab === 'rank' ? rankView() : S.tab === 'ana' ? anaView() : S.tab === 'data' ? dataView() : S.sel >= 0 ? districtView(S.sel) : cityView();
  b.innerHTML = v;
  if (S.tab === 'ana') drawScatter();
  renderPeek();
}
function renderAll() { renderTop(); renderLens(); renderPanel(); if (S.chatOpen) renderChatPanel(); fillLabels(); updOff(); }

function cityView() {
  const C = E.C || CITY.C, cfg = cityById(S.city), k = S.lens, ds = CITY.ds;
  const cnt = C ? C.meta.counts : null;
  const sub = cnt ? L(`${ds.length} ${CITY.zones ? plural(ds.length, 'зона', 'зоны', 'зон') + ' вокруг микрорайонов' : plural(ds.length, 'район', 'района', 'районов')}, ${big(cnt.buildings)} зданий и ${nf(cnt.roads_km, 0)} км улиц. Карта OpenStreetMap, жара и зелень со спутника Landsat.`, `${ds.length} ${CITY.zones ? 'zones around neighbourhoods' : 'districts'}, ${big(cnt.buildings)} buildings and ${nf(cnt.roads_km, 0)} km of streets. OpenStreetMap map, heat and greenery from Landsat.`) : '';
  const sorted = ds.slice().sort((a, b) => (lensVal(k, b) - lensVal(k, a)) * lensGood(k));
  const vals = ds.map(d => lensVal(k, d)), vmax = Math.max(...vals.map(Math.abs), 1e-6), vmin = Math.min(...vals);
  const bar = d => { const v = lensVal(k, d); if (k === 'lst') { const m = Math.max(...vals.map(Math.abs), 0.5); return 50 + 50 * v / m; } return k === 'idx' ? v : 100 * (v - Math.min(0, vmin)) / (vmax - Math.min(0, vmin) || 1); };
  const best = sorted[0], worst = sorted[sorted.length - 1];
  const lv = liveOf(S.city);
  const live = lv && lv.pm != null ? `<section class="live"><h2>${L('Сейчас в городе', 'Right now')} <i class="tag live">LIVE</i></h2>
    <div class="kpis"><div><b>${nf(lv.pm, 0)}</b><span>PM2.5, ${MET.pm.u()}<br>${L('в', '')} ${nf(lv.pm / WHO, 1)} ${L('раза выше нормы ВОЗ', '× the WHO guideline')}</span></div>${lv.t != null ? `<div><b>${nf(lv.t, 0)}°</b><span>${L('воздух', 'air')}${lv.ws != null ? `<br>${L('ветер', 'wind')} ${nf(lv.ws, 0)} ${L('м/с', 'm/s')} ${windName(lv.wd)}` : ''}</span></div>` : ''}</div>
    <p class="src">Open-Meteo, CAMS ${L('(модель атмосферы, ~40 км)', '(atmospheric model, ~40 km)')}, ${esc(lv.time.replace('T', ' '))}</p></section>` : '';
  return `<header class="ph"><h1>${esc(cn(cfg))}</h1><p class="sub">${sub}</p></header>
  <section class="pair"><button type="button" class="pc good" data-act="pick:${best.i}"><span>${k === 'idx' ? L('Комфортнее всего', 'Most comfortable') : L('Лучше всего', 'Best')}</span><b>${esc(dl(best))}</b><em>${esc(lensFmt(k, lensVal(k, best)))}</em></button><button type="button" class="pc bad" data-act="pick:${worst.i}"><span>${k === 'idx' ? L('Больше всего проблем', 'Most problems') : L('Хуже всего', 'Worst')}</span><b>${esc(dl(worst))}</b><em>${esc(lensFmt(k, lensVal(k, worst)))}</em></button></section>
  <section><h2>${lensTitle(k)}</h2><p class="hint">${LENS_HINT[k]()}</p>
  <ol class="bars">${sorted.map(d => `<li><button type="button" data-act="pick:${d.i}"><span class="bn">${esc(dl(d))}</span><span class="bv">${esc(lensFmt(k, lensVal(k, d)))}</span><span class="bt"><i style="width:${clamp(bar(d), 2, 100)}%;background:${lensHex(k, d)}"></i></span></button></li>`).join('')}</ol>
  <p class="src">${srcLine(k)}</p></section>
  ${live}
  ${satInsight()}
  <section class="fact"><h2>${L('Воздух Казахстана в 2025 году', 'Kazakhstan’s air in 2025')}</h2>
  <div class="fbars"><div><span>${L('Казахстан', 'Kazakhstan')}</span><i style="width:100%"></i><b>23,4</b></div><div><span>${L('Норма ВОЗ', 'WHO guideline')}</span><i style="width:${(5 / 23.4) * 100}%"></i><b>5</b></div></div>
  <p>${L('Среднегодовой PM2.5 в стране — 23,4 мкг/м³, в 4,7 раза выше нормы ВОЗ. Казахстан на 29-м месте из 143 стран по загрязнению воздуха.', 'The national annual PM2.5 mean is 23.4 µg/m³, 4.7 times the WHO guideline. Kazakhstan ranks 29th of 143 countries for air pollution.')}</p>
  <p class="src">IQAir, ${L('отчёт за 2025 год; ВОЗ, 2021', '2025 report; WHO, 2021')}</p></section>`;
}
function satInsight() {
  const ds = CITY.ds.filter(d => d.m && d.m.lst != null);
  if (ds.length < 2 || !CITY.C.sat) return '';
  const hot = ds.reduce((a, b) => (b.m.lst > a.m.lst ? b : a)), cool = ds.reduce((a, b) => (b.m.lst < a.m.lst ? b : a));
  const gr = ds.reduce((a, b) => (b.green > a.green ? b : a)), bare = ds.reduce((a, b) => (b.green < a.green ? b : a));
  const dates = CITY.C.sat.dates.slice().sort();
  return `<section><h2>${L('Что видно со спутника', 'What the satellite sees')}</h2>
  <div class="sat2"><button type="button" data-act="lensd:lst:${hot.i}"><b>${nf(hot.m.lst - cool.m.lst, 1)} °C</b><span>${L(`разница летней температуры поверхности: ${esc(dl(hot))} жарче всех, ${esc(dl(cool))} прохладнее`, `summer surface temperature gap: ${esc(dl(hot))} is hottest, ${esc(dl(cool))} coolest`)}</span></button>
  <button type="button" data-act="lensd:green:${gr.i}"><b>${nf(gr.green, 0)}% / ${nf(bare.green, 0)}%</b><span>${L(`зелени в районе ${esc(dl(gr))} и в районе ${esc(dl(bare))}`, `greenery in ${esc(dl(gr))} and in ${esc(dl(bare))}`)}</span></button></div>
  <p class="src">Landsat 8/9, ${dates.length} ${L(plural(dates.length, 'снимок', 'снимка', 'снимков'), 'scenes')} ${L('с', 'from')} ${esc(dates[0] || '')} ${L('по', 'to')} ${esc(dates[dates.length - 1] || '')}</p></section>`;
}
const lensTitle = k => ({ idx: L('Комфорт по районам', 'Comfort by district'), pm: L('PM2.5 по районам', 'PM2.5 by district'), lst: L('Летний перегрев по районам', 'Summer heat by district'), green: L('Зелень по районам', 'Greenery by district'), transit: L('Доступность остановок', 'Access to stops') }[k]);
const srcLine = k => (k === 'idx' ? L('Жара и зелень измерены по спутнику Landsat, транспорт и застройка — по карте OpenStreetMap, воздух — оценка модели.', 'Heat and greenery are measured by the Landsat satellite, transit and built-up land on the OpenStreetMap map; air is a model estimate.')
  : MET[k].src === 'sat' ? L('Измерено по снимкам Landsat 8 и 9 за лето 2025.', 'Measured on Landsat 8 and 9 images of summer 2025.')
  : MET[k].src === 'osm' ? L('Измерено по карте OpenStreetMap (данные Overture Maps).', 'Measured on the OpenStreetMap map (Overture Maps data).') : L('Оценка модели по доле частных домов с печным отоплением, промзон и плотности застройки. Это ориентир, а не измерение.', 'Model estimate from the share of stove-heated houses, industry and density. A guide, not a measurement.'));
const cap = s => (s ? s[0].toUpperCase() + s.slice(1) : s);
const plural = (n, a, b, c) => { const m = n % 100, d = n % 10; return m > 10 && m < 20 ? c : d === 1 ? a : d >= 2 && d <= 4 ? b : c; };

function districtView(i) {
  const d = CITY.ds[i], c = d.idx, r = rankOf(i), n = CITY.ds.length, dg = diagnose(d), ms = rankMeasures(i).filter(x => x.g > 0.05).slice(0, 3);
  const B = CITY.bounds, A = CITY.ds;
  const row = k => {
    const v = d[k], [lo, hi] = B[k], t = hi - lo > 1e-9 ? (v - lo) / (hi - lo) : 0.5, avg = mean(A.map(x => x[k])), ta = hi - lo > 1e-9 ? (avg - lo) / (hi - lo) : 0.5;
    const good = BAD[k] ? v <= avg : v >= avg;
    const note = k === 'pm' ? L(`в ${nf(v / WHO, 1)} раза выше нормы ВОЗ`, `${nf(v / WHO, 1)}× the WHO guideline`)
      : k === 'lst' ? (Math.abs(v) < 0.3 ? L('как в среднем по городу', 'about the city average') : v > 0 ? L('теплее среднего по городу', 'warmer than the city average') : L('прохладнее среднего по городу', 'cooler than the city average'))
      : (good ? L('лучше среднего по городу', 'better than the city average') : L('хуже среднего по городу', 'worse than the city average')) + ` (${fmv(k, avg)})`;
    return `<li><div class="mt"><span>${MET[k].n()} <i class="tag">${SRC[d.src[k]]()}</i></span><b>${fmv(k, v)}</b></div><div class="track"><em style="left:${clamp(ta, 0, 1) * 100}%"></em><i class="${good ? 'g' : 'b'}" style="left:${clamp(t, 0, 1) * 100}%"></i></div><small>${note}</small></li>`;
  };
  const m = d.m || {};
  const facts = d.m ? [
    m.lst != null ? [L('Поверхность летом', 'Summer surface'), nf(m.lst, 1) + ' °C'] : null,
    m.elev != null ? [L('Высота над морем', 'Elevation'), nf(m.elev, 0) + L(' м', ' m')] : null,
    [L('Площадь', 'Area'), nf(m.area, 1) + L(' км²', ' km²')],
    [L('Зданий', 'Buildings'), nf(m.nb, 0)],
    [L('Частные дома', 'Private houses'), nf(m.priv, 0) + L('% жилья', '% of housing')],
    m.parks != null ? [L('Парки и скверы', 'Parks and squares'), nf(m.parks, 0) + '%'] : null,
    [L('Промзоны', 'Industrial land'), nf(m.ind, 1) + '%'],
    [L('Остановок', 'Stops'), m.stops ? nf(m.stops, 0) : '—']
  ].filter(Boolean) : [];
  const others = A.filter(x => x.i !== i);
  const cmpI = S.cmp >= 0 && S.cmp !== i ? S.cmp : -1;
  return `<button type="button" class="back" data-act="unsel">${ico('back')}${esc(cn(cityById(S.city)))}</button>
  <header class="ph"><h1>${esc(cap(dn(d)))}</h1></header>
  <div class="score"><b style="color:${lensInk('idx', d)}">${nf(c, 0)}</b><div><strong>${L('Комфорт', 'Comfort')} ${verdict(c)}</strong><span>${L(`${r}-е место из ${n}`, `#${r} of ${n}`)}</span></div></div>
  <ul class="mets">${MK.map(row).join('')}</ul>
  <section><h2>${L('Главные проблемы', 'Main problems')}</h2>${dg.length ? `<ul class="probs">${dg.map(x => `<li><b>${PROB[x.k].n(x.s)}</b><span>${PROB[x.k].m()}</span></li>`).join('')}</ul>` : `<p class="mu">${L('По правилам диагностики явных проблем нет.', 'No problems flagged by the diagnostic rules.')}</p>`}</section>
  ${ms.length ? `<section><h2>${L('Что даст больше всего', 'What helps most')}</h2><ol class="meas">${ms.map(x => `<li><span>${x.m.n()}</span><b>+${nf(x.g, 1)}</b></li>`).join('')}</ol><p class="src">${L('Прирост индекса комфорта по коэффициентам модели из статьи. Это ориентир, а не прогноз.', 'Comfort index gain from the paper’s model coefficients. A guide, not a forecast.')}</p></section>` : ''}
  ${facts.length ? `<section><h2>${L('Район по карте', 'The district on the map')}</h2><dl class="facts">${facts.map(f => `<div><dt>${f[0]}</dt><dd>${f[1]}</dd></div>`).join('')}</dl></section>` : ''}
  <section><h2>${L('Сравнить', 'Compare')}</h2><select id="cmpSel" class="sel" aria-label="${L('Район для сравнения', 'District to compare')}"><option value="-1">${L('Выберите район', 'Choose a district')}</option>${others.map(o => `<option value="${o.i}" ${o.i === cmpI ? 'selected' : ''}>${esc(dl(o))}</option>`).join('')}</select>
  ${cmpI >= 0 ? cmpTable(i, cmpI) : ''}</section>`;
}
function cmpTable(a, b) {
  const A = CITY.ds[a], B = CITY.ds[b];
  const win = (k, x, y) => (k === 'idx' ? (x > y ? 0 : x < y ? 1 : -1) : BAD[k] ? (x < y ? 0 : x > y ? 1 : -1) : x > y ? 0 : x < y ? 1 : -1);
  const rows = [['idx', L('Комфорт', 'Comfort'), A.idx, B.idx, v => nf(v, 0)], ...MK.map(k => [k, MET[k].n(), A[k], B[k], v => fmv(k, v)])];
  return `<table class="cmp"><thead><tr><th></th><th>${esc(dl(A))}</th><th>${esc(dl(B))}</th></tr></thead><tbody>${rows.map(([k, n, x, y, f]) => { const w = win(k, x, y); return `<tr><td>${n}</td><td class="${w === 0 ? 'w' : ''}">${f(x)}</td><td class="${w === 1 ? 'w' : ''}">${f(y)}</td></tr>`; }).join('')}</tbody></table>`;
}

function rankView() {
  const A = CITY.ds.slice().sort((a, b) => b.idx - a.idx);
  return `<header class="ph"><h1>${L('Рейтинг районов', 'District ranking')}</h1><p class="sub">${L('По индексу комфорта. Нажмите на район, чтобы открыть его на карте.', 'By comfort index. Tap a district to open it on the map.')}</p></header>
  <div class="scroll"><table class="rank"><thead><tr><th>#</th><th>${L('Район', 'District')}</th><th>${L('Индекс', 'Index')}</th>${MK.map(k => `<th title="${esc(MET[k].full())}">${MET[k].n()}<small>${esc(MET[k].u())}</small></th>`).join('')}</tr></thead><tbody>
  ${A.map((d, r) => `<tr data-act="pick:${d.i}" tabindex="0"><td>${r + 1}</td><td class="nm">${esc(dl(d))}</td><td><b class="ix" style="--c:${lensHex('idx', d)}">${nf(d.idx, 0)}</b></td>${MK.map(k => `<td>${MET[k].rel ? sg(d[k], MET[k].d) : nf(d[k], MET[k].d)}</td>`).join('')}</tr>`).join('')}
  </tbody></table></div>
  <p class="src">${L('Воздух — PM2.5 в мкг/м³ (модель). Жара — отклонение температуры поверхности от среднего по городу, °C (Landsat). Зелень — % площади с растительностью (Landsat). Транспорт и застройка — % по карте OpenStreetMap.', 'Air is PM2.5 in µg/m³ (model). Heat is the surface temperature deviation from the city mean, °C (Landsat). Greenery is % of area with vegetation (Landsat). Transit and built-up land are % from OpenStreetMap.')}</p>`;
}

function anaView() {
  const c = corrStat(S.cor.x, S.cor.y), opt = sel => MK.map(k => `<option value="${k}" ${k === sel ? 'selected' : ''}>${MET[k].n()}</option>`).join('');
  const base = CITY.ds.map(d => comfort(d, W0)), cur = CITY.ds.map(d => d.idx), rho = spearman(base, cur);
  const wsum = MK.reduce((s, k) => s + S.w[k], 0) || 1;
  const dir = c.r < 0 ? L('отрицательная', 'negative') : L('положительная', 'positive');
  return `<header class="ph"><h1>${L('Анализ', 'Analysis')}</h1><p class="sub">${L('Связи между показателями районов и устойчивость рейтинга.', 'Links between district indicators and how stable the ranking is.')}</p></header>
  <section><h2>${L('Связь двух показателей', 'Link between two indicators')}</h2>
  <div class="row2"><label>${L('По горизонтали', 'Horizontal')}<select class="sel" id="corX">${opt(S.cor.x)}</select></label><label>${L('По вертикали', 'Vertical')}<select class="sel" id="corY">${opt(S.cor.y)}</select></label></div>
  <svg id="scat" class="scat" role="img" aria-label="${L('Диаграмма рассеяния', 'Scatter plot')}"></svg>
  <p class="big">r = ${nf(c.r, 2)} <span>n = ${c.n}${isFinite(c.p) ? `, p = ${c.p < 0.001 ? '< 0,001' : nf(c.p, 3)}` : ''}</span></p>
  <p>${L(`${rStrength(c.r)[0].toUpperCase() + rStrength(c.r).slice(1)} ${Math.abs(c.r) >= 0.2 ? dir + ' ' : ''}связь.`, `${rStrength(c.r)[0].toUpperCase() + rStrength(c.r).slice(1)} ${Math.abs(c.r) >= 0.2 ? dir + ' ' : ''}link.`)}${isFinite(c.lo) ? ` ${L('95% интервал', '95% interval')}: ${nf(c.lo, 2)}…${nf(c.hi, 2)}.` : ''}</p>
  ${c.n < 10 ? `<p class="warn">${L(`Районов всего ${c.n}: при n < 10 корреляция неустойчива. Считайте её подсказкой для проверки, а не выводом.`, `Only ${c.n} districts: with n < 10 a correlation is unstable. Treat it as a hint to check, not a conclusion.`)}</p>` : ''}
  ${MET[S.cor.x].src === 'model' || MET[S.cor.y].src === 'model' ? `<p class="src">${L('Воздух и жара — оценки модели, построенные из застройки и зелени. Их связь с этими показателями частично заложена в модель.', 'Air and heat are model estimates built from built-up land and greenery, so part of their link with those indicators comes from the model itself.')}</p>` : ''}</section>
  <section><h2>${L('Веса индекса комфорта', 'Comfort index weights')}</h2>
  <div class="wts">${MK.map(k => `<label><span>${MET[k].n()}</span><input type="range" min="0" max="60" step="5" value="${Math.round(S.w[k] * 100)}" data-w="${k}" aria-label="${MET[k].n()}"><b id="wv-${k}">${nf((100 * S.w[k]) / wsum, 0)}%</b></label>`).join('')}</div>
  <p>${L('Совпадение с рейтингом при весах из статьи', 'Agreement with the ranking under the paper’s weights')}: <b>ρ = ${nf(rho, 2)}</b>. ${rho > 0.9 ? L('Рейтинг почти не зависит от выбора весов.', 'The ranking barely depends on the weights.') : rho > 0.6 ? L('Порядок районов немного меняется.', 'The order of districts shifts a little.') : L('Порядок районов сильно зависит от весов.', 'The order depends strongly on the weights.')}</p>
  <button type="button" class="btn" data-act="wreset">${ico('reset')}${L('Веса из статьи: 30, 20, 20, 15, 15', 'Paper weights: 30, 20, 20, 15, 15')}</button></section>
  <section><h2>${L('Как считается', 'How it is calculated')}</h2>
  <ul class="meth">
  <li>${L('<b>Зелень</b>: доля ячеек 50×50 м, где летний вегетационный индекс NDVI по снимкам Landsat 8 и 9 выше 0,4.', '<b>Greenery</b>: share of 50×50 m cells where the summer NDVI from Landsat 8 and 9 is above 0.4.')}</li>
  <li>${L('<b>Транспорт</b>: доля площади зданий в 400 м от остановки.', '<b>Transit</b>: share of building footprint within 400 m of a stop.')}</li>
  <li>${L('<b>Застройка</b>: доля площади района под зданиями.', '<b>Built-up</b>: share of district land covered by buildings.')}</li>
  <li>${L('<b>Воздух</b>: 23,4 мкг/м³ (среднее по стране, IQAir 2025), распределённые по районам по доле частных домов, промзон и плотности застройки.', '<b>Air</b>: 23.4 µg/m³ (national mean, IQAir 2025) distributed across districts by the share of private houses, industry and built-up density.')}</li>
  <li>${L('<b>Жара</b>: средняя температура поверхности района по 6 безоблачным снимкам Landsat за июнь–август 2025 минус среднее по городу. Снимки выровнены по медиане, чтобы разные дни были сопоставимы.', '<b>Heat</b>: mean land surface temperature of the district from 6 cloud-free Landsat scenes of June–August 2025 minus the city mean. Scenes are aligned by their medians so different days are comparable.')}</li>
  <li>${L('<b>Индекс</b>: показатели приводятся к шкале 0–1 внутри города (для воздуха, жары и застройки шкала обратная) и складываются с весами.', '<b>Index</b>: indicators are scaled 0–1 within the city (reversed for air, heat and built-up land) and summed with the weights.')}</li></ul></section>`;
}
function drawScatter() {
  const svg = $('#scat');
  if (!svg) return;
  const c = corrStat(S.cor.x, S.cor.y), W = svg.clientWidth || 320, H = Math.round(Math.min(260, W * 0.72)), p = { l: 40, r: 12, t: 12, b: 34 };
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.style.height = H + 'px';
  const xs = c.x, ys = c.y, x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const px = x0 - (x1 - x0) * 0.08 || x0 - 1, qx = x1 + (x1 - x0) * 0.08 || x1 + 1, py = y0 - (y1 - y0) * 0.1 || y0 - 1, qy = y1 + (y1 - y0) * 0.1 || y1 + 1;
  const X = v => p.l + ((v - px) / (qx - px)) * (W - p.l - p.r), Y = v => H - p.b - ((v - py) / (qy - py)) * (H - p.t - p.b);
  const ticks = (a, b) => { const s = (b - a) / 3; return [a + s * 0.5, a + s * 1.5, a + s * 2.5]; };
  let h = '';
  ticks(py, qy).forEach(v => { h += `<line x1="${p.l}" x2="${W - p.r}" y1="${Y(v)}" y2="${Y(v)}" class="gr"/><text x="${p.l - 6}" y="${Y(v) + 4}" text-anchor="end" class="ax">${nf(v, Math.abs(qy - py) < 6 ? 1 : 0)}</text>`; });
  ticks(px, qx).forEach(v => { h += `<text x="${X(v)}" y="${H - p.b + 16}" text-anchor="middle" class="ax">${nf(v, Math.abs(qx - px) < 6 ? 1 : 0)}</text>`; });
  h += `<text x="${W - p.r}" y="${H - 4}" text-anchor="end" class="al">${esc(MET[S.cor.x].n())}${MET[S.cor.x].u() ? ', ' + esc(MET[S.cor.x].u()) : ''}</text>`;
  h += `<line x1="${X(px)}" y1="${Y(c.icpt + c.slope * px)}" x2="${X(qx)}" y2="${Y(c.icpt + c.slope * qx)}" class="fit"/>`;
  const placed = [];
  CITY.ds.forEach((d, i) => {
    const cx = X(xs[i]), cy = Y(ys[i]);
    h += `<circle cx="${cx}" cy="${cy}" r="${S.sel === i ? 7 : 5.5}" class="pt${S.sel === i ? ' on' : ''}" data-act="pick:${i}"><title>${esc(dl(d))}</title></circle>`;
    const lw = Math.min(110, dl(d).length * 6.4);
    let lx = cx + 9, ly = cy + 4;
    if (lx + lw > W - p.r) lx = cx - 9 - lw;
    for (let k = 0; k < 4 && placed.some(r => lx < r[2] && lx + lw > r[0] && ly - 10 < r[3] && ly + 2 > r[1]); k++) ly += 12;
    placed.push([lx, ly - 10, lx + lw, ly + 2]);
    h += `<text x="${lx}" y="${ly}" class="pl">${esc(dl(d).length > 17 ? dl(d).slice(0, 16) + '…' : dl(d))}</text>`;
  });
  svg.innerHTML = h;
}

function dataView() {
  const cu = CUSTOM[S.city] || {};
  return `<header class="ph"><h1>${L('Данные', 'Data')}</h1><p class="sub">${L('Загрузите свои значения или границы, скачайте отчёт.', 'Upload your own values or boundaries, download a report.')}</p></header>
  <section><h2>${L('Свои данные', 'Your data')}</h2>
  <label class="drop" id="drop"><input type="file" id="file" accept=".csv,.geojson,.json,text/csv,application/json" hidden>${ico('up')}<b>${L('Выберите или перетащите файл', 'Choose or drop a file')}</b><span>${L('CSV со значениями по районам или GeoJSON со своими границами зон', 'CSV with district values or GeoJSON with your own zone boundaries')}</span></label>
  ${cu.file ? `<p class="okmsg">${esc(cu.file)}${cu.hit != null ? L(`: сопоставлено районов — ${cu.hit}`, `: districts matched — ${cu.hit}`) : ''} <button type="button" class="lnk" data-act="clearcsv">${L('Убрать', 'Remove')}</button></p>` : ''}
  <p class="hint">${L('CSV: столбец name и любые из pm25, green, lst, transit, density. Районы сопоставляются по названию. GeoJSON: полигоны в градусах; показатели для каждой зоны посчитаются по карте автоматически.', 'CSV: a name column and any of pm25, green, lst, transit, density. Districts are matched by name. GeoJSON: polygons in degrees; indicators for each zone are computed from the map automatically.')}</p>
  <button type="button" class="btn" data-act="tpl">${ico('down')}${L('Шаблон CSV для этого города', 'CSV template for this city')}</button></section>
  <section><h2>${L('Отчёт', 'Report')}</h2><div class="btns">
  <button type="button" class="btn pri" data-act="report">${ico('down')}${L('Скачать отчёт', 'Download report')}</button>
  <button type="button" class="btn" data-act="copy">${ico('copy')}${L('Копировать таблицу', 'Copy table')}</button>
  ${E.ok ? `<button type="button" class="btn" data-act="shot">${ico('cam')}${L('Снимок карты', 'Map snapshot')}</button>` : ''}</div></section>
  <section><h2>${L('О проекте', 'About')}</h2>
  <p>${L('UrbanTwin — цифровой двойник для семи городов Казахстана. Он показывает, как распределены по районам воздух, летний перегрев, зелень и транспорт, и подсказывает, где меры дадут больше эффекта.', 'UrbanTwin is a digital twin for seven cities of Kazakhstan. It shows how air, summer heat, greenery and transit are distributed across districts and suggests where measures will pay off most.')}</p>
  <dl class="facts src2"><div><dt>${L('Карта', 'Map')}</dt><dd>© ${L('участники', 'contributors')} OpenStreetMap, ODbL; Overture Maps, ${L('выпуск', 'release')} 2026-12-16</dd></div><div><dt>${L('Спутник', 'Satellite')}</dt><dd>Landsat 8/9 Collection 2 (USGS), ${L('лето 2025', 'summer 2025')}; Microsoft Planetary Computer</dd></div><div><dt>${L('Рельеф', 'Terrain')}</dt><dd>AWS Terrain Tiles (SRTM ${L('и другие', 'and others')})</dd></div><div><dt>${L('Воздух', 'Air')}</dt><dd>IQAir 2025, ${L('норма ВОЗ 2021', 'WHO 2021 guideline')}${LIVE.st === 'live' ? ', Open-Meteo (CAMS)' : ''}</dd></div><div><dt>${L('Модель', 'Model')}</dt><dd>${L('коэффициенты из статьи проекта UrbanTwin, 2026', 'coefficients from the UrbanTwin project paper, 2026')}</dd></div></dl></section>`;
}

// ---------------- welcome ----------------
function showWelcome() {
  const w = $('#welcome');
  w.innerHTML = `<div class="wcard" role="dialog" aria-modal="true" aria-labelledby="wt">
  <div class="wbrand"><img src="${LOGO}" alt=""><span class="wm">Urban<b>Twin</b></span></div>
  <h1 id="wt">${L('Воздух, жара и зелень районов на настоящей карте города', 'Air, heat and greenery of every district on the real city map')}</h1>
  <p>${L('Семь городов Казахстана в 3D: настоящие улицы, здания и рельеф, а жара и зелень — по снимкам спутника Landsat. Выберите, кто вы, и мы начнём с главного для вас.', 'Seven cities of Kazakhstan in 3D with real streets, buildings and terrain, and heat and greenery from Landsat satellite images. Tell us who you are and we will start with what matters to you.')}</p>
  <div class="roles">${ROLES.map(r => `<button type="button" data-act="role:${r.k}"><b>${r.n()}</b><span>${r.d()}</span></button>`).join('')}</div>
  <button type="button" class="lnk" data-act="role:skip">${L('Просто посмотреть город', 'Just explore the city')}</button>
  <span id="wload">${CITY ? L('Карта готова', 'The map is ready') : L('Загружаю карту…', 'Loading the map…')}</span></div>`;
  w.hidden = false;
  document.body.classList.add('welcome-on');
  setTimeout(() => { const b = w.querySelector('.roles button'); b && b.focus({ preventScroll: true }); }, 50);
}
function hideWelcome() { $('#welcome').hidden = true; document.body.classList.remove('welcome-on'); }

// ---------------- loading ----------------
function setLoading(txt, frac) {
  const l = $('#loading');
  l.hidden = false;
  $('#ltext').textContent = txt;
  $('#lbar').style.width = Math.round(clamp(frac, 0, 1) * 100) + '%';
}
function hideLoading() { const l = $('#loading'); l.classList.add('done'); setTimeout(() => { l.hidden = true; l.classList.remove('done'); }, 400); }

// ---------------- map interaction ----------------
// local satellite value under the pointer (heat and greenery lenses)
function localSat(g) {
  if (!g || !CITY || !CITY.C || !CITY.C.sat || (S.lens !== 'lst' && S.lens !== 'green')) return '';
  const s = satAt(CITY.C.sat, g[0], g[1]);
  if (!s) return '';
  return S.lens === 'lst' ? L(`здесь ≈ ${nf(s.lst, 0)} °C`, `here ≈ ${nf(s.lst, 0)} °C`) : L(`здесь NDVI ${nf(s.ndvi, 2)}`, `here NDVI ${nf(s.ndvi, 2)}`);
}
function onMapClick(i, g) {
  const loc = localSat(g);
  if (loc && isPhone()) toast((i >= 0 ? dl(CITY.ds[i]) + ': ' : '') + loc, 2600);
  if (i < 0) { if (S.sel >= 0) unselect(); return; }
  selectD(i);
}
function onMapHover(i, x, y, g) {
  setOutline('hov', i === S.sel ? -1 : i);
  if (i < 0 || !CITY) { tipHide(); return; }
  const d = CITY.ds[i], loc = localSat(g);
  tipShow(`<b>${esc(dl(d))}</b> ${esc(lensFmt(S.lens, lensVal(S.lens, d)))}${loc ? `<span class="tl">${esc(loc)}</span>` : ''}`, x, y);
}
function selectD(i, fly = true) {
  if (!CITY || !CITY.ds[i]) return;
  S.sel = i; S.tab = 'city';
  if (S.cmp === i) S.cmp = -1;
  tipHide();
  setOutline('hov', -1);
  if (isPhone() && S.sheet === 'peek') setSheet('half');
  if (document.body.classList.contains('panel-min')) { document.body.classList.remove('panel-min'); renderTop(); }
  renderPanel(); renderTabs();
  $('#pbody').scrollTop = 0;
  apply3D();
  updOff();
  if (fly && E.ok) flyDistrict(i);
  saveState();
}
function unselect() {
  S.sel = -1; S.cmp = -1;
  renderPanel(); apply3D();
  saveState();
}
function setLens(k) {
  if (!LENS.some(l => l.k === k)) return;
  S.lens = k;
  renderLens(); renderPanel(); apply3D(); updOff();
  saveState();
}

// ---------------- uploads ----------------
async function handleFile(f) {
  if (!f) return;
  try {
    const txt = await f.text(), name = f.name.slice(0, 80);
    if (/\.(geo)?json$/i.test(name) || /^\s*\{/.test(txt)) {
      const zones = parseGeoJSON(txt, E.C.meta);
      CUSTOM[S.city] = { zones, file: name };
      toast(L('Считаю показатели для ваших зон по карте…', 'Computing indicators for your zones from the map…'));
      await rebuildCity(true);
      toast(L(`Готово: ${zones.length} ${plural(zones.length, 'зона', 'зоны', 'зон')} из файла ${name}`, `Done: ${zones.length} zones from ${name}`));
    } else {
      const rows = parseCSV(txt);
      CUSTOM[S.city] = { rows, file: name };
      await rebuildCity(false);
      const hit = CUSTOM[S.city].hit || 0;
      toast(hit ? L(`Загружено: сопоставлено районов — ${hit} из ${rows.length}`, `Loaded: ${hit} of ${rows.length} districts matched`) : L('Ни одно название не совпало с районами города. Проверьте столбец name.', 'No names matched the city districts. Check the name column.'));
    }
  } catch (e) {
    toast(L('Не получилось прочитать файл: ', 'Could not read the file: ') + (e && e.message ? e.message : e), 6000);
  }
}
function csvTemplate() {
  return 'name,pm25,green,lst,transit,density\n' + CITY.ds.map(d => [dn(d).replace(/,/g, ' '), d.pm.toFixed(1), d.green.toFixed(1), d.lst.toFixed(1), d.transit.toFixed(0), d.dens.toFixed(1)].join(',')).join('\n') + '\n';
}
function tableText() {
  const head = [L('Район', 'District'), L('Индекс', 'Index'), 'PM2.5', L('Зелень %', 'Greenery %'), L('Жара °C', 'Heat °C'), L('Транспорт %', 'Transit %'), L('Застройка %', 'Built-up %')];
  return [head.join('\t'), ...CITY.ds.slice().sort((a, b) => b.idx - a.idx).map(d => [dn(d), d.idx.toFixed(0), d.pm.toFixed(1), d.green.toFixed(1), d.lst.toFixed(1), d.transit.toFixed(0), d.dens.toFixed(1)].join('\t'))].join('\n');
}
function reportHTML() {
  const cfg = cityById(S.city), A = CITY.ds.slice().sort((a, b) => b.idx - a.idx), date = new Date().toLocaleDateString(S.lang === 'en' ? 'en-GB' : 'ru-RU');
  const rows = A.map((d, r) => `<tr><td>${r + 1}</td><td>${esc(dn(d))}</td><td><b>${nf(d.idx, 0)}</b></td>${MK.map(k => `<td>${fmv(k, d[k])}</td>`).join('')}<td>${esc(diagnose(d).map(x => PROB[x.k].n(x.s)).join(', ') || '—')}</td></tr>`).join('');
  return `<!DOCTYPE html><html lang="${S.lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>UrbanTwin — ${esc(cn(cfg))}</title>
<style>body{font:15px/1.5 system-ui,sans-serif;color:#121A21;max-width:980px;margin:40px auto;padding:0 20px}h1{font-size:30px;margin:0 0 4px}table{border-collapse:collapse;width:100%;margin:18px 0}th,td{border-bottom:1px solid #E3E6E3;padding:8px 6px;text-align:left;vertical-align:top}th{font-weight:600;color:#56616B}.mu{color:#56616B}</style></head><body>
<h1>UrbanTwin: ${esc(cn(cfg))}</h1><p class="mu">${L('Отчёт от', 'Report of')} ${date}. ${L('Карта: © участники OpenStreetMap, Overture Maps. Жара и зелень: Landsat 8/9, лето 2025. Воздух по районам — оценка модели.', 'Map: © OpenStreetMap contributors, Overture Maps. Heat and greenery: Landsat 8/9, summer 2025. District air is a model estimate.')}</p>
<table><thead><tr><th>#</th><th>${L('Район', 'District')}</th><th>${L('Индекс', 'Index')}</th>${MK.map(k => `<th>${MET[k].n()}</th>`).join('')}<th>${L('Проблемы', 'Problems')}</th></tr></thead><tbody>${rows}</tbody></table>
<p class="mu">${L('Индекс комфорта 0–100: веса', 'Comfort index 0–100, weights')} ${MK.map(k => MET[k].n() + ' ' + Math.round(S.w[k] * 100)).join(', ')}. ${L('Среднегодовой PM2.5 в Казахстане — 23,4 мкг/м³ (IQAir 2025), норма ВОЗ — 5 мкг/м³.', 'Kazakhstan annual PM2.5 mean 23.4 µg/m³ (IQAir 2025), WHO guideline 5 µg/m³.')}</p></body></html>`;
}
let DL = null, SAMPLE = null;
async function saveFile(name, data, type) {
  if (DL) {
    try { await DL.save({ filename: name, data: new Blob([data], { type }) }); toast(L('Файл сохранён: ', 'File saved: ') + name); return; }
    catch (e) { if (e && e.code && /declin|cancel|abort/i.test(e.code + ' ' + (e.message || ''))) return; }
  }
  try {
    const a = document.createElement('a');
    a.href = typeof data === 'string' && data.startsWith('data:') ? data : URL.createObjectURL(new Blob([data], { type }));
    a.download = name; document.body.appendChild(a); a.click(); a.remove();
    toast(L('Скачивание началось: ', 'Download started: ') + name);
  } catch (e) { toast(L('Скачивание недоступно в этом окне. Используйте копирование таблицы.', 'Downloads are unavailable here. Use Copy table instead.')); }
}
async function copyText(t) {
  try { await navigator.clipboard.writeText(t); toast(L('Таблица скопирована', 'Table copied')); }
  catch (e) { toast(L('Не удалось скопировать в этом окне', 'Copying is not available here')); }
}
