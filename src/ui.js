// ============ UI: panels, lens bar, sheet, welcome, uploads, report ============
const IC = {
  chev: 'M6 9l6 6 6-6', back: 'M15 5l-7 7 7 7', close: 'M6 6l12 12M18 6L6 18', send: 'M5 12h13M13 6l6 6-6 6',
  bell: 'M6 16v-5a6 6 0 1 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0', cal: 'M4 6h16v14H4zM4 10h16M8 3v5M16 3v5',
  get: 'M12 3v11M8 10l4 4 4-4M4 15v5h16v-5', out: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6', show: 'M4 5h16v10H4zM9 19h6M12 15v4',
  help: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM9.5 9.5a2.5 2.5 0 1 1 3.6 2.2c-.8.4-1.1.9-1.1 1.8M12 16.6v.1',
  plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', home: 'M3 11l9-7 9 7M6 9.5V20h12V9.5', tilt: 'M12 3l9 5-9 5-9-5 9-5zM3 13l9 5 9-5',
  ask: 'M4 5h16v11H10l-5 4v-4H4z', up: 'M12 15V4M7 9l5-5 5 5M4 20h16', down: 'M12 4v11M7 10l5 5 5-5M4 20h16',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1', search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4.2-4.2',
  share: 'M16 6l-4-4-4 4M12 2v13M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7', spk: 'M11 5L6 9H3v6h3l5 4V5zM15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13', spkoff: 'M11 5L6 9H3v6h3l5 4V5zM22 9l-6 6M16 9l6 6', cam: 'M3 8h4l2-3h6l2 3h4v12H3zM12 17a3.5 3.5 0 100-7 3.5 3.5 0 000 7z', reset: 'M4 4v6h6M20 12a8 8 0 10-2.3 5.7'
};
const ico = (k, c = '') => `<svg class="i ${c}" viewBox="0 0 24 24" aria-hidden="true"><path d="${IC[k]}"/></svg>`;
const SRC = { osm: () => L('карта', 'map', 'карта'), sat: () => L('спутник', 'satellite', 'серік'), model: () => L('модель', 'model', 'модель'), csv: () => L('ваш файл', 'your file', 'сіздің файлыңыз'), live: () => 'LIVE' };
const ROLES = [
  { k: 'res', n: () => L('Житель', 'Resident', 'Тұрғын'), d: () => L('Чем я дышу и где летом прохладнее', 'What I breathe and where summer is cooler', 'Немен тыныс алып жүрмін және жазда қай жер салқын'), lens: 'pm', tab: 'city' },
  { k: 'stu', n: () => L('Школьник или студент', 'Student', 'Оқушы немесе студент'), d: () => L('Как устроен город и откуда берётся смог', 'How the city works and where smog comes from', 'Қала қалай құрылған және смог қайдан шығады'), lens: 'idx', tab: 'city' },
  { k: 'pro', n: () => L('Специалист акимата', 'City official', 'Әкімдік маманы'), d: () => L('Где проблемы и какие меры дадут эффект', 'Where the problems are and what pays off', 'Мәселе қайда және қандай шаралар нәтиже береді'), lens: 'idx', tab: 'rank' },
  { k: 'rsh', n: () => L('Исследователь', 'Researcher', 'Зерттеуші'), d: () => L('Данные, связи и методика расчёта', 'Data, correlations and method', 'Деректер, байланыстар және есептеу әдістемесі'), lens: 'lst', tab: 'ana' }
];
const LENS_HINT = {
  idx: () => L('Индекс от 0 до 100 из пяти показателей: воздух, зелень, жара, транспорт и застройка. Чем выше, тем комфортнее район по сравнению с остальными.', 'An index from 0 to 100 built from five indicators: air, greenery, heat, transit and built-up land. Higher means more comfortable than the other districts.', 'Бес көрсеткіштен құралған 0-ден 100-ге дейінгі индекс: ауа, жасыл желек, ыстық, көлік және құрылыс. Неғұрлым жоғары болса, аудан басқаларға қарағанда соғұрлым жайлы.'),
  pm: () => L('Оценка среднегодового PM2.5. Выше там, где больше частных домов с печным отоплением и промзон.', 'Estimated annual PM2.5. Higher where there are more stove-heated private houses and industrial zones.', 'Жылдық орташа PM2.5 бағасы. Пешпен жылытылатын жеке үйлер мен өнеркәсіп аймақтары көп жерде жоғары.'),
  lst: () => L('Температура поверхности по снимкам Landsat 8 и 9, июнь–август 2025. Карта показывает каждые 50 метров: греют крыши, асфальт и промзоны, остужают парки, вода и предгорья.', 'Land surface temperature from Landsat 8 and 9, June–August 2025, every 50 metres: roofs, asphalt and industry heat up, parks, water and foothills stay cool.', 'Landsat 8 және 9 суреттері бойынша жер беті температурасы, 2025 жылғы маусым–тамыз. Карта әр 50 метрді көрсетеді: шатырлар, асфальт пен өнеркәсіп аймақтары қыздырады, саябақтар, су мен тау бөктерлері салқындатады.'),
  green: () => L('Доля площади с живой растительностью (NDVI выше 0,4) по снимкам Landsat за лето 2025. Учитывает и деревья во дворах, которых нет на карте.', 'Share of land with live vegetation (NDVI above 0.4) on Landsat images of summer 2025, including courtyard trees missing from maps.', 'Landsat-тың 2025 жылғы жазғы суреттері бойынша тірі өсімдігі бар аумақтың үлесі (NDVI 0,4-тен жоғары). Картада жоқ аулалардағы ағаштар да ескеріледі.'),
  transit: () => L('Доля застройки в 400 метрах пешком от остановки. Остановки показаны синими точками.', 'Share of buildings within a 400 m walk of a stop. Stops are shown as blue dots.', 'Аялдамадан жаяу 400 метр қашықтықтағы құрылыс үлесі. Аялдамалар көк нүктелермен көрсетілген.')
};
const LENS_ENDS = { idx: () => [L('ниже', 'lower', 'төмен'), L('выше', 'higher', 'жоғары')], pm: () => [L('чище', 'cleaner', 'таза'), L('грязнее', 'dirtier', 'лас')], lst: () => [L('прохладнее', 'cooler', 'салқын'), L('жарче', 'hotter', 'ыстық')], green: () => [L('меньше', 'less', 'аз'), L('больше', 'more', 'көп')], transit: () => [L('хуже', 'worse', 'нашар'), L('лучше', 'better', 'жақсы')] };

// ---------------- small helpers ----------------
let TT = 0;
function toast(msg, ms = 3600, sel = false) { const t = $('#toast'); t.textContent = msg; t.classList.toggle('sel', sel); t.classList.add('on'); clearTimeout(TT); TT = setTimeout(() => t.classList.remove('on'), ms); }
function tipShow(html, x, y) { const t = $('#tip'); t.innerHTML = html; t.hidden = false; moveTip(x, y); }
function moveTip(x, y) { const t = $('#tip'); if (t.hidden) return; t.style.transform = `translate(${Math.round(Math.min(x + 14, innerWidth - t.offsetWidth - 8))}px,${Math.round(y + 16)}px)`; }
function tipHide() { $('#tip').hidden = true; }
// beside a control, on the side away from the screen's edge
function tipBeside(el, html) {
  tipShow(html, 0, 0);
  const t = $('#tip'), r = el.getBoundingClientRect(), left = r.left > innerWidth / 2;
  t.style.transform = `translate(${Math.round(left ? r.left - t.offsetWidth - 10 : r.right + 10)}px,${Math.round(r.top + (r.height - t.offsetHeight) / 2)}px)`;
}
// the screen's own margins in px: status bar or notch (t, l, r), home indicator (b)
const inset = side => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sa' + side)) || 0;
// the card's right edge once its width has settled: folding it and the wide ranking glide, and the map moves along
function panelRight() {
  const p = $('#panel'), t = p.getAnimations ? p.getAnimations().find(a => a.transitionProperty === 'width') : null;
  return p.getBoundingClientRect().left + (t ? parseFloat(t.effect.getKeyframes().pop().width) : p.offsetWidth);
}
let OFF = { l: 0, r: 0, t: 0, b: 0 };
function panelOffset() { return OFF; }
// screen margins the map keeps clear of: header on top; on phones the layer dock and the sheet below
function updOff() {
  const root = document.documentElement.style, dock = $('#lens').offsetHeight || 60;
  if (document.body.classList.contains('show-on')) {
    // presentation: only the caption card covers the map (along the bottom on phones, at the left on wider screens)
    const c = $('#show .shc'), r = c ? c.getBoundingClientRect() : null;
    OFF = { l: 0, r: 0, t: 0, b: 0 };
    if (r && r.width > innerWidth * 0.6) OFF.b = innerHeight - r.top + 12; else if (r) OFF.l = r.right + 16;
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
    const er = Math.max(16, inset('r')), eb = Math.max(16, inset('b'));
    OFF = { l: panelRight() + 8, r: (S.chatOpen ? $('#chat').offsetWidth + 12 : 48) + er, t: ($('#top').offsetHeight || 64) + 6, b: dock + 10 + eb };
  }
  root.setProperty('--sheet', (isPhone() ? sheetPx() : 0) + 'px');
}
const PEEK = 88;   // style.css: --peek
// visible height of the phone sheet in each state; the sheet, the layer dock and the map buttons all hang on it (--sheet)
function sheetPxOf(s) {
  const top = OFF.t || 70, full = Math.min(innerHeight - top, $('#panel').offsetHeight || innerHeight);
  return s === 'peek' ? PEEK + inset('b') : s === 'half' ? Math.round(innerHeight * 0.5) : full;
}
function sheetPx() { return sheetPxOf(S.sheet); }
function setSheet(s) {
  S.sheet = s;
  const p = $('#panel');
  p.dataset.sheet = s;
  p.style.transform = '';
  $('#lens').style.opacity = '';
  updOff();
  if (E.ok) requestRender();
  if (isPhone()) recomposeSoon(340);   // the sheet lands first, then the map moves
}
// a finger holds the sheet at height h: everything that hangs on --sheet follows; the dock fades out near full height,
// where it would run into the top bar
function dragSheet(h) {
  document.documentElement.style.setProperty('--sheet', Math.round(h) + 'px');
  const half = sheetPxOf('half'), full = sheetPxOf('full');
  $('#lens').style.opacity = String(clamp((full - h) / Math.max(1, (full - half) * 0.4), 0, 1));
}

// ---------------- top bar & city menu ----------------
function renderTop() {
  $('#cityName').textContent = cn(cityById(S.city));
  const lg = LANGS.find(l => l.k === S.lang) || LANGS[1];
  $('#bLang').textContent = lg.s;
  $('#bLang').setAttribute('aria-label', L('Язык интерфейса', 'Interface language', 'Интерфейс тілі') + ': ' + lg.n);
  $('#askTxt').textContent = L('Спросить ИИ', 'Ask AI', 'ЖИ-ден сұрау');
  $('#bAsk').setAttribute('aria-label', L('Спросить ИИ', 'Ask AI', 'ЖИ-ден сұрау'));
  $('#bAsk').setAttribute('aria-expanded', String(!!S.chatOpen));
  $('#searchTxt').textContent = L('Поиск', 'Search', 'Іздеу');
  $('#bSearch').setAttribute('aria-label', L('Найти район или улицу', 'Find a district or street', 'Аудан немесе көше табу'));
  $('#bSearch').hidden = typeof openSearch !== 'function';
  $('#bSearch').setAttribute('aria-expanded', String(!$('#search').hidden));
  $('#showTxt').textContent = L('Показ', 'Present', 'Көрсетілім');
  $('#bShow').setAttribute('aria-label', L('Режим показа', 'Presentation mode', 'Көрсетілім режимі'));
  $('#bShow').hidden = typeof startShow !== 'function';
  $('#shareTxt').textContent = L('Поделиться', 'Share', 'Бөлісу');
  $('#bShare').setAttribute('aria-label', L('Поделиться ссылкой на этот вид', 'Share a link to this view', 'Осы көрініске сілтемемен бөлісу'));
  $('.pmin').setAttribute('aria-label', document.body.classList.contains('panel-min') ? L('Развернуть панель', 'Expand the panel', 'Панельді ашу') : L('Свернуть панель', 'Collapse the panel', 'Панельді жию'));
  $('#bNorth').setAttribute('aria-label', L('Повернуть карту на север', 'Turn the map to north', 'Картаны солтүстікке бұру'));
  $('#cityBtn').setAttribute('aria-label', L('Выбрать город', 'Choose a city', 'Қаланы таңдау') + ': ' + cn(cityById(S.city)));
  // labels written into the page for the first paint, in the chosen language from here on
  [['zin', L('Приблизить', 'Zoom in', 'Жақындату')], ['zout', L('Отдалить', 'Zoom out', 'Алыстату')],
    ['tilt', L('Вид сверху или в перспективе', 'Top or perspective view', 'Жоғарыдан немесе перспективада қарау')],
    ['locate', L('Где я', 'Where am I', 'Мен қайдамын')], ['orbit', L('Облёт города', 'Fly around the city', 'Қаланы айналып ұшу')], ['home', L('Показать весь город', 'Show the whole city', 'Бүкіл қаланы көрсету')]]
    .forEach(([a, t]) => { const b = $(`#mapbtns [data-act="${a}"]`); if (b) b.setAttribute('aria-label', t); });
  $('#mapbtns [data-act="locate"]').hidden = inClaude() || !navigator.geolocation;
  if (E.R) E.R.domElement.setAttribute('aria-label', L('Объёмная модель города', '3D model of the city', 'Қаланың көлемді моделі'));
  if (!LASTP) $('#ltext').textContent = L('Загружаю карту…', 'Loading the map…', 'Карта жүктелуде…');
  document.documentElement.lang = S.lang;
}
function renderCityMenu() {
  const extra = [isPhone() && typeof startShow === 'function' && ['show', L('Режим показа', 'Presentation mode', 'Көрсетілім режимі')], isPhone() && ['share', L('Поделиться ссылкой', 'Share a link', 'Сілтемемен бөлісу')],
    ['help', L('Как управлять картой', 'How to move the map', 'Картаны басқару')],
    canInstall() && ['install', L('Установить приложение', 'Install the app', 'Қосымшаны орнату'), 'get']].filter(Boolean);
  $('#cityMenu').innerHTML = CITIES.map(c => `<button type="button" role="option" aria-selected="${c.id === S.city}" data-act="city:${c.id}">${esc(cn(c))}</button>`).join('')
    + extra.map(([a, t, i], j) => `<button type="button" class="mshow${j ? ' mx' : ''}" data-act="${a}">${ico(i || a)}${t}</button>`).join('');
}
function toggleCityMenu(on) {
  const m = $('#cityMenu'), open = on == null ? m.hidden : on;
  if (open) { toggleLangMenu(false); renderCityMenu(); }
  m.hidden = !open;
  $('#cityBtn').setAttribute('aria-expanded', String(open));
}

function toggleLangMenu(on) {
  const m = $('#langMenu'), open = on == null ? m.hidden : on;
  if (open) {
    toggleCityMenu(false);
    m.innerHTML = LANGS.map(l => `<button type="button" role="menuitemradio" aria-checked="${l.k === S.lang}" lang="${l.k}" data-act="lang:${l.k}">${l.n}</button>`).join('');
  }
  m.hidden = !open;
  $('#bLang').setAttribute('aria-expanded', String(open));
}
function setLang(k) {
  if (k === S.lang || !LANGS.some(l => l.k === k)) return;
  S.lang = k; saveState(); renderAll(); appPrefs();
  if (!$('#welcome').hidden) showWelcome();
  if (!E.ok) draw2D();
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
  const k = S.lens, el = $('#lens');
  let box = el.querySelector('.lbox'), seg = box && box.querySelector('.seg');
  if (!seg || seg.querySelectorAll('[role=tab]').length !== LENS.length) {
    const btns = LENS.map(l => `<button type="button" role="tab" data-act="lens:${l.k}"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${LENS_IC[l.k]}"/></svg><span></span></button>`).join('');
    el.innerHTML = `<div class="lbox"><div class="seg" role="tablist"><i class="sind" aria-hidden="true"></i>${btns}</div></div>`;
    box = el.querySelector('.lbox'); seg = box.querySelector('.seg');
  }
  seg.setAttribute('aria-label', L('Что показать на карте', 'What to show on the map', 'Картада не көрсету керек'));
  const bs = seg.querySelectorAll('[role=tab]');
  LENS.forEach((l, j) => { const b = bs[j], n = l.n(), sp = b.querySelector('span'); b.setAttribute('aria-selected', String(l.k === k)); b.title = n; if (sp.textContent !== n) { sp.textContent = n; sp.dataset.t = n; } });
  const lg = box.querySelector('.lg'), nh = CITY ? legendHTML(k) : '';
  if (lg) lg.outerHTML = nh; else if (nh) box.insertAdjacentHTML('beforeend', nh);
  renderPeek();
  fitLens();
}
// the lens bar folds in steps when the space between the card and the chat gets short:
// l1 puts the legend above the buttons, l2 also shows only icons on the lenses that are not chosen
let lensRO = null, lensRAF = 0;
function fitLens() {
  const el = $('#lens'), box = el && el.querySelector('.lbox'), seg = box && box.querySelector('.seg');
  if (!box) return;
  if (!lensRO && typeof ResizeObserver === 'function') { lensRO = new ResizeObserver(() => { cancelAnimationFrame(lensRAF); lensRAF = requestAnimationFrame(fitLens); }); lensRO.observe(el); }
  el.classList.remove('l1', 'l2', 'l3');
  if (!isPhone()) {
    const over = () => box.scrollWidth > box.clientWidth + 1 || seg.scrollWidth > seg.clientWidth + 1;
    if (over()) el.classList.add('l1');
    if (over()) el.classList.add('l2');
    if (over()) el.classList.add('l3');
  }
  placeInd(seg.querySelector('.sind'), seg.querySelector('[aria-selected="true"]'), false);
  // the lens bar's height decides where the map buttons stand on tablets and how much map stays clear
  const h = el.offsetHeight;
  if (h !== fitLens.h) { fitLens.h = h; updOff(); recomposeSoon(120); }
}
// phone sheet, folded: the legend and one line about the city or the chosen district
function renderPeek() {
  const el = $('#peek');
  if (!el || !CITY) { if (el) el.innerHTML = ''; return; }
  const k = S.lens, d = S.sel >= 0 ? CITY.ds[S.sel] : null, n = CITY.ds.length;
  const sum = d
    ? `<b class="pn">${esc(dl(d))}</b><span class="pv" style="color:${lensInk(k, d)}">${esc(lensFmt(k, lensVal(k, d)))}</span><span class="pr">${k === 'idx' ? L(`${rankOf(S.sel)}-е место из ${n}`, `#${rankOf(S.sel)} of ${n}`, `${n} ішінен ${rankOf(S.sel)}-орын`) : esc(MET[k] ? MET[k].n() : '')}</span>`
    : `<b class="pn">${esc(cn(cityById(S.city)))}</b><span class="pr">${CITY.zones ? L(`${n} ${plural(n, 'зона', 'зоны', 'зон')}`, `${n} zones`, `${n} аймақ`) : L(`${n} ${plural(n, 'район', 'района', 'районов')}`, `${n} districts`, `${n} аудан`)}</span>`;
  el.innerHTML = `${legendHTML(k)}<button type="button" class="sum" data-act="sheet" aria-label="${L('Открыть карточку', 'Open the card', 'Карточканы ашу')}">${sum}<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 15l6-6 6 6"/></svg></button>`;
}
function legendHTML(k) {
  let st = RAMP[k].map(s => `${s[1]} ${s[0] * 100}%`).join(',');
  let [a, b] = LENS_ENDS[k]();
  let lo, hi;
  const sat = CITY.C && CITY.C.sat;
  if (k === 'lst' && sat && CITY.lstMean != null) { const A = CITY.lstSpan || 6; lo = nf(CITY.lstMean - A, 0) + '°'; hi = nf(CITY.lstMean + A, 0) + '°'; a = L('лето 2025', 'summer 2025', '2025 жаз'); }
  else if (k === 'green' && sat) { lo = ''; hi = ''; a = L('нет зелени', 'bare', 'жасыл жоқ'); b = L('густая зелень', 'dense green', 'қалың жасыл'); }
  else if (k === 'idx') { const v = CITY.ds.map(d => d.idx); lo = nf(Math.min(...v), 0); hi = nf(Math.max(...v), 0); }
  else if (k === 'lst') { const [x, y] = CITY.bounds.lst, m = Math.max(Math.abs(x), Math.abs(y), 0.5); lo = sg(-m, 1) + '°'; hi = sg(m, 1) + '°'; }
  else { const [x, y] = CITY.bounds[k], pc = MET[k].u() === '%' ? '%' : ''; lo = nf(x, MET[k].d) + pc; hi = nf(y, MET[k].d) + pc; }
  if (k === 'pm') a = L('за год', 'yearly', 'жылдық');
  return `<div class="lg" aria-hidden="true"><span>${a}<b>${lo}</b></span><i style="background:linear-gradient(90deg,${st})"></i><span><b>${hi}</b>${b}</span></div>`;
}

// ---------------- panel ----------------
const TABS = [
  { k: 'city', n: () => (S.sel >= 0 ? L('Район', 'District', 'Аудан') : L('Город', 'City', 'Қала')) },
  { k: 'rank', n: () => L('Рейтинг', 'Ranking', 'Рейтинг') },
  { k: 'ana', n: () => L('Анализ', 'Analysis', 'Талдау') },
  { k: 'data', n: () => L('Данные', 'Data', 'Деректер') }
];
// tabs and lens buttons are updated in place, so keyboard focus stays and the indicator can slide
function renderTabs() {
  const el = $('#tabs');
  let bs = el.querySelectorAll('[role=tab]');
  if (bs.length !== TABS.length) {
    el.innerHTML = TABS.map(t => `<button type="button" role="tab" data-act="tab:${t.k}"></button>`).join('') + '<i class="tind" aria-hidden="true"></i>';
    bs = el.querySelectorAll('[role=tab]');
    if (!tabsRO && typeof ResizeObserver === 'function') { tabsRO = new ResizeObserver(() => placeInd(el.querySelector('.tind'), el.querySelector('[aria-selected="true"]'), true)); tabsRO.observe(el); }
  }
  TABS.forEach((t, j) => { const b = bs[j], n = t.n(); b.setAttribute('aria-selected', String(S.tab === t.k)); if (b.textContent !== n) { b.textContent = n; b.dataset.t = n; } });
  placeInd(el.querySelector('.tind'), el.querySelector('[aria-selected="true"]'), true);
}
let tabsRO = null;
// moves an indicator under button b; inset keeps it inside the button's padding (the tab underline).
// It slides by transform alone: the box takes its new size at once, a scale draws it at the old size and place,
// and the transition runs the scale and the move back to identity (FLIP). The first placement, and any after
// the bar was hidden, jumps instead of sliding in from nowhere.
function placeInd(ind, b, inset) {
  if (!ind) return;
  if (!b || !b.offsetWidth) { ind.style.opacity = '0'; ind._at = null; return; }
  const cs = inset ? getComputedStyle(b) : null, pl = inset ? parseFloat(cs.paddingLeft) : 0, pr = inset ? parseFloat(cs.paddingRight) : 0;
  const to = { x: b.offsetLeft + pl, w: b.offsetWidth - pl - pr, y: inset ? 0 : b.offsetTop, h: b.offsetHeight };
  const key = `${to.x}|${to.w}|${to.y}|${to.h}`;
  if (ind._at && ind._at.key === key) return;
  // where it is drawn now, mid-slide included
  let fr = null;
  if (ind._at && !reduceMotion()) {
    const P = ind.parentNode, q = P.getBoundingClientRect(), r = ind.getBoundingClientRect();
    fr = { x: r.left - q.left - P.clientLeft + P.scrollLeft, y: r.top - q.top - P.clientTop + P.scrollTop, w: r.width, h: r.height };
  }
  ind.style.transition = 'none';
  ind.style.opacity = '';
  ind.style.width = to.w + 'px';
  if (!inset) ind.style.height = to.h + 'px';
  const dest = `translate(${to.x}px,${to.y}px)`;
  ind.style.transform = fr && to.w > 0 && to.h > 0 ? `translate(${fr.x}px,${fr.y}px) scale(${fr.w / to.w},${inset ? 1 : fr.h / to.h})` : dest;
  void ind.offsetWidth;
  ind.style.transition = '';
  ind.style.transform = dest;
  ind._at = { key };
  if (ind.parentNode) ind.parentNode.classList.add('ok');
}
function renderPanel() {
  panelHover(-1);
  renderTabs();
  const b = $('#pbody');
  if (!CITY) { b.innerHTML = `<p class="mu">${L('Загружаю карту…', 'Loading the map…', 'Карта жүктелуде…')}</p>`; return; }
  const v = S.tab === 'rank' ? rankView() : S.tab === 'ana' ? anaView() : S.tab === 'data' ? dataView() : S.sel >= 0 ? districtView(S.sel) : cityView();
  b.innerHTML = v;
  // motion only when the view itself changes: a district card does not depend on the layer
  const dv = S.tab === 'city' && S.sel >= 0, key = [S.city, S.tab, dv ? S.sel : S.lens].join('|'), fresh = key !== PVIEW;
  PVIEW = key;
  b.classList.remove('pin');
  if (fresh && !reduceMotion()) { void b.offsetWidth; b.classList.add('pin'); if (dv) countUp(b.querySelector('.ring b'), CITY.ds[S.sel].idx, 800); }
  // the ranking table needs a wider card on laptops; the map margins follow once the width settles
  const wide = S.tab === 'rank';
  if (document.body.classList.contains('rank-wide') !== wide) { document.body.classList.toggle('rank-wide', wide); updOff(); recompose(); }
  if (S.tab === 'ana') drawScatter();
  renderPeek();
}
function renderAll() { renderTop(); renderLens(); renderPanel(); if (S.chatOpen) renderChatPanel(); fillLabels(); updOff(); }
let PVIEW = '';
// counts a number up from zero in step with the ring; ends on the exact formatted value
function countUp(el, to, ms = 700) {
  if (!el) return;
  const end = nf(to, 0);
  if (reduceMotion()) { el.textContent = end; return; }
  const t0 = performance.now(), ease = t => 1 - Math.pow(1 - t, 3);
  const tick = now => {
    if (!el.isConnected) return;
    const t = Math.min(1, (now - t0) / ms);
    el.textContent = t < 1 ? nf(to * ease(t), 0) : end;
    if (t < 1) requestAnimationFrame(tick);
  };
  el.textContent = nf(0, 0);
  requestAnimationFrame(tick);
}

function cityView() {
  const C = E.C || CITY.C, cfg = cityById(S.city), k = S.lens, ds = CITY.ds;
  const cnt = C ? C.meta.counts : null;
  const sub = cnt ? L(`${ds.length} ${CITY.zones ? plural(ds.length, 'зона', 'зоны', 'зон') + ' вокруг микрорайонов' : plural(ds.length, 'район', 'района', 'районов')}, ${big(cnt.buildings)} зданий и ${nf(cnt.roads_km, 0)} км улиц. Карта OpenStreetMap, жара и зелень со спутника Landsat.`, `${ds.length} ${CITY.zones ? 'zones around neighbourhoods' : 'districts'}, ${big(cnt.buildings)} buildings and ${nf(cnt.roads_km, 0)} km of streets. OpenStreetMap map, heat and greenery from Landsat.`, `${ds.length} ${CITY.zones ? 'аймақ (шағын аудандар маңында)' : 'аудан'}, ${big(cnt.buildings)} ғимарат және ${nf(cnt.roads_km, 0)} км көше. Карта — OpenStreetMap, ыстық пен жасыл желек — Landsat серігінен.`) : '';
  const sorted = ds.slice().sort((a, b) => (lensVal(k, b) - lensVal(k, a)) * lensGood(k));
  const vals = ds.map(d => lensVal(k, d)), vmax = Math.max(...vals.map(Math.abs), 1e-6), vmin = Math.min(...vals);
  const bar = d => { const v = lensVal(k, d); if (k === 'lst') { const m = Math.max(...vals.map(Math.abs), 0.5); return 50 + 50 * v / m; } return k === 'idx' ? v : 100 * (v - Math.min(0, vmin)) / (vmax - Math.min(0, vmin) || 1); };
  const best = sorted[0], worst = sorted[sorted.length - 1];
  const live = liveHTML() + airHTML();
  return `<header class="ph"><h1>${esc(cn(cfg))}</h1><p class="sub">${sub}</p></header>
  <section class="pair"><button type="button" class="pc good" data-act="pick:${best.i}"><span>${k === 'idx' ? L('Комфортнее всего', 'Most comfortable', 'Ең жайлы') : L('Лучше всего', 'Best', 'Ең жақсы')}</span><b>${esc(dl(best))}</b><em>${esc(lensFmt(k, lensVal(k, best)))}</em></button><button type="button" class="pc bad" data-act="pick:${worst.i}"><span>${k === 'idx' ? L('Больше всего проблем', 'Most problems', 'Мәселесі ең көп') : L('Хуже всего', 'Worst', 'Ең нашар')}</span><b>${esc(dl(worst))}</b><em>${esc(lensFmt(k, lensVal(k, worst)))}</em></button></section>
  <section><h2>${lensTitle(k)}</h2><p class="hint">${LENS_HINT[k]()}</p>
  <ol class="bars">${sorted.map(d => `<li><button type="button" data-act="pick:${d.i}"><span class="bn">${esc(dl(d))}</span><span class="bv">${esc(lensFmt(k, lensVal(k, d)))}</span><span class="bt"><i style="width:${clamp(bar(d), 2, 100)}%;background:${lensHex(k, d)}"></i></span></button></li>`).join('')}</ol>
  <p class="src">${srcLine(k)}</p></section>
  ${live}
  ${satInsight()}
  <section class="fact"><h2>${L('Воздух Казахстана в 2025 году', 'Kazakhstan’s air in 2025', '2025 жылы Қазақстанның ауасы')}</h2>
  <div class="fbars"><div><span>${L('Казахстан', 'Kazakhstan', 'Қазақстан')}</span><i style="width:100%"></i><b>23,4</b></div><div><span>${L('Норма ВОЗ', 'WHO guideline', 'ДДСҰ нормасы')}</span><i style="width:${(5 / 23.4) * 100}%"></i><b>5</b></div></div>
  <p>${L('Среднегодовой PM2.5 в стране — 23,4 мкг/м³, в 4,7 раза выше нормы ВОЗ. Казахстан на 29-м месте из 143 стран по загрязнению воздуха.', 'The national annual PM2.5 mean is 23.4 µg/m³, 4.7 times the WHO guideline. Kazakhstan ranks 29th of 143 countries for air pollution.', 'Елдегі жылдық орташа PM2.5 — 23,4 мкг/м³, бұл ДДСҰ нормасынан 4,7 есе жоғары. Ауаның ластануы бойынша Қазақстан 143 елдің ішінде 29-орында.')}</p>
  <p class="src">IQAir, ${L('отчёт за 2025 год; ВОЗ, 2021', '2025 report; WHO, 2021', '2025 жылғы есеп; ДДСҰ, 2021')}</p></section>`;
}
function satInsight() {
  const ds = CITY.ds.filter(d => d.m && d.m.lst != null);
  if (ds.length < 2 || !CITY.C.sat) return '';
  const hot = ds.reduce((a, b) => (b.m.lst > a.m.lst ? b : a)), cool = ds.reduce((a, b) => (b.m.lst < a.m.lst ? b : a));
  const gr = ds.reduce((a, b) => (b.green > a.green ? b : a)), bare = ds.reduce((a, b) => (b.green < a.green ? b : a));
  const dates = CITY.C.sat.dates.slice().sort();
  return `<section><h2>${L('Что видно со спутника', 'What the satellite sees', 'Серіктен не көрінеді')}</h2>
  <div class="sat2"><button type="button" data-act="lensd:lst:${hot.i}"><b>${nf(hot.m.lst - cool.m.lst, 1)} °C</b><span>${L(`разница летней температуры поверхности: ${esc(dl(hot))} жарче всех, ${esc(dl(cool))} прохладнее`, `summer surface temperature gap: ${esc(dl(hot))} is hottest, ${esc(dl(cool))} coolest`, `жазғы жер беті температурасының айырмасы: ${esc(dl(hot))} ең ыстық, ${esc(dl(cool))} ең салқын`)}</span></button>
  <button type="button" data-act="lensd:green:${gr.i}"><b>${nf(gr.green, 0)}% / ${nf(bare.green, 0)}%</b><span>${L(`зелени в районе ${esc(dl(gr))} и в районе ${esc(dl(bare))}`, `greenery in ${esc(dl(gr))} and in ${esc(dl(bare))}`, `${esc(dl(gr))} және ${esc(dl(bare))} аудандарындағы жасыл желек`)}</span></button></div>
  <p class="src">Landsat 8/9, ${dates.length} ${L(plural(dates.length, 'снимок', 'снимка', 'снимков'), 'scenes', 'сурет')} ${L('с', 'from', '')} ${esc(dates[0] || '')} ${L('по', 'to', '–')} ${esc(dates[dates.length - 1] || '')}</p></section>`;
}
const lensTitle = k => ({ idx: L('Комфорт по районам', 'Comfort by district', 'Аудандар бойынша жайлылық'), pm: L('PM2.5 по районам', 'PM2.5 by district', 'Аудандар бойынша PM2.5'), lst: L('Летний перегрев по районам', 'Summer heat by district', 'Аудандар бойынша жазғы қызу'), green: L('Зелень по районам', 'Greenery by district', 'Аудандар бойынша жасыл желек'), transit: L('Доступность остановок', 'Access to stops', 'Аялдамалардың қолжетімділігі') }[k]);
const srcLine = k => (k === 'idx' ? L('Жара и зелень измерены по спутнику Landsat, транспорт и застройка — по карте OpenStreetMap, воздух — оценка модели.', 'Heat and greenery are measured by the Landsat satellite, transit and built-up land on the OpenStreetMap map; air is a model estimate.', 'Ыстық пен жасыл желек Landsat серігімен, көлік пен құрылыс OpenStreetMap картасымен өлшенген, ауа — модель бағасы.')
  : MET[k].src === 'sat' ? L('Измерено по снимкам Landsat 8 и 9 за лето 2025.', 'Measured on Landsat 8 and 9 images of summer 2025.', 'Landsat 8 және 9-дың 2025 жылғы жазғы суреттері бойынша өлшенген.')
  : MET[k].src === 'osm' ? L('Измерено по карте OpenStreetMap (данные Overture Maps).', 'Measured on the OpenStreetMap map (Overture Maps data).', 'OpenStreetMap картасы бойынша өлшенген (Overture Maps деректері).') : L('Оценка модели по доле частных домов с печным отоплением, промзон и плотности застройки. Это ориентир, а не измерение.', 'Model estimate from the share of stove-heated houses, industry and density. A guide, not a measurement.', 'Пешпен жылытылатын жеке үйлердің, өнеркәсіп аймақтарының үлесі мен құрылыс тығыздығы бойынша модель бағасы. Бұл өлшем емес, бағдар.'));
const cap = s => (s ? s[0].toUpperCase() + s.slice(1) : s);
const plural = (n, a, b, c) => { const m = n % 100, d = n % 10; return m > 10 && m < 20 ? c : d === 1 ? a : d >= 2 && d <= 4 ? b : c; };

function districtView(i) {
  const d = CITY.ds[i], c = d.idx, r = rankOf(i), n = CITY.ds.length, dg = diagnose(d), ms = rankMeasures(i).filter(x => x.g > 0.05).slice(0, 3);
  const B = CITY.bounds, A = CITY.ds;
  const row = k => {
    const v = d[k], [lo, hi] = B[k], t = hi - lo > 1e-9 ? (v - lo) / (hi - lo) : 0.5, avg = mean(A.map(x => x[k])), ta = hi - lo > 1e-9 ? (avg - lo) / (hi - lo) : 0.5;
    const good = BAD[k] ? v <= avg : v >= avg;
    const note = k === 'pm' ? L(`в ${nf(v / WHO, 1)} раза выше нормы ВОЗ`, `${nf(v / WHO, 1)}× the WHO guideline`, `ДДСҰ нормасынан ${nf(v / WHO, 1)} есе жоғары`)
      : k === 'lst' ? (Math.abs(v) < 0.3 ? L('как в среднем по городу', 'about the city average', 'қала орташасындай') : v > 0 ? L('теплее среднего по городу', 'warmer than the city average', 'қала орташасынан жылы') : L('прохладнее среднего по городу', 'cooler than the city average', 'қала орташасынан салқын'))
      : (good ? L('лучше среднего по городу', 'better than the city average', 'қала орташасынан жақсы') : L('хуже среднего по городу', 'worse than the city average', 'қала орташасынан нашар')) + ` (${fmv(k, avg)})`;
    return `<li><div class="mt"><span>${MET[k].n()} <i class="tag">${SRC[d.src[k]]()}</i></span><b>${fmv(k, v)}</b></div><div class="track"><em style="left:${clamp(ta, 0, 1) * 100}%"></em><i class="${good ? 'g' : 'b'}" style="left:${clamp(t, 0, 1) * 100}%"></i></div><small>${note}</small></li>`;
  };
  const m = d.m || {};
  const facts = d.m ? [
    m.lst != null ? [L('Поверхность летом', 'Summer surface', 'Жазда жер беті'), nf(m.lst, 1) + ' °C'] : null,
    m.elev != null ? [L('Высота над морем', 'Elevation', 'Теңіз деңгейінен биіктігі'), nf(m.elev, 0) + L(' м', ' m', ' м')] : null,
    [L('Площадь', 'Area', 'Аумағы'), nf(m.area, 1) + L(' км²', ' km²', ' км²')],
    [L('Зданий', 'Buildings', 'Ғимарат'), nf(m.nb, 0)],
    [L('Частные дома', 'Private houses', 'Жеке үйлер'), nf(m.priv, 0) + L('% жилья', '% of housing', '% тұрғын үй')],
    m.parks != null ? [L('Парки и скверы', 'Parks and squares', 'Саябақтар мен скверлер'), nf(m.parks, 0) + '%'] : null,
    [L('Промзоны', 'Industrial land', 'Өнеркәсіп аймақтары'), nf(m.ind, 1) + '%'],
    [L('Остановок', 'Stops', 'Аялдама'), m.stops ? nf(m.stops, 0) : '—']
  ].filter(Boolean) : [];
  const others = A.filter(x => x.i !== i);
  const cmpI = S.cmp >= 0 && S.cmp !== i ? S.cmp : -1;
  const avg = mean(A.map(x => x.idx)), dv = Math.round(c - avg), pts = v => L(`${v} ${plural(v, 'пункт', 'пункта', 'пунктов')}`, `${v} ${v === 1 ? 'point' : 'points'}`, `${v} ұпай`);
  const vs = dv > 0 ? L(`На <b>${pts(dv)}</b> выше среднего по городу (${nf(avg, 0)})`, `<b>${pts(dv)}</b> above the city average (${nf(avg, 0)})`, `Қала орташасынан (${nf(avg, 0)}) <b>${pts(dv)}</b> жоғары`)
    : dv < 0 ? L(`На <b>${pts(-dv)}</b> ниже среднего по городу (${nf(avg, 0)})`, `<b>${pts(-dv)}</b> below the city average (${nf(avg, 0)})`, `Қала орташасынан (${nf(avg, 0)}) <b>${pts(-dv)}</b> төмен`)
    : L(`На уровне среднего по городу (${nf(avg, 0)})`, `About the city average (${nf(avg, 0)})`, `Қала орташасы деңгейінде (${nf(avg, 0)})`);
  return `<button type="button" class="back" data-act="unsel">${ico('back')}${esc(cn(cityById(S.city)))}</button>
  <header class="ph hero"><h1>${esc(cap(dn(d)))}</h1>
  <div class="score" style="--sc:${lensHex('idx', d)}"><div class="ring" role="img" aria-label="${L(`Индекс комфорта ${nf(c, 0)} из 100`, `Comfort index ${nf(c, 0)} of 100`, `Жайлылық индексі: 100-ден ${nf(c, 0)}`)}"><svg viewBox="0 0 64 64" aria-hidden="true"><circle class="rt" cx="32" cy="32" r="28.5" pathLength="100"/><circle class="ra" cx="32" cy="32" r="28.5" pathLength="100" style="--v:${clamp(c, 0, 100).toFixed(1)};stroke:${inkFor(lensHex('idx', d), '#FFFFFF', 3)}"/></svg><b aria-hidden="true" style="color:${lensInk('idx', d)}" data-to="${c}">${nf(c, 0)}</b></div><div class="vt"><strong>${L('Комфорт', 'Comfort', 'Жайлылық')} ${verdict(c)}</strong><span class="rk">${L(`${r}-е место из ${n}`, `#${r} of ${n}`, `${n} ішінен ${r}-орын`)}</span><span class="vs ${dv > 0 ? 'up' : dv < 0 ? 'dn' : ''}">${vs}</span></div></div></header>
  <ul class="mets">${MK.map(row).join('')}</ul>
  <section><h2>${L('Главные проблемы', 'Main problems', 'Басты мәселелер')}</h2>${dg.length ? `<ul class="probs">${dg.map(x => `<li><b>${PROB[x.k].n(x.s)}</b><span>${PROB[x.k].m()}</span></li>`).join('')}</ul>` : `<p class="mu">${L('По правилам диагностики явных проблем нет.', 'No problems flagged by the diagnostic rules.', 'Диагностика ережелері бойынша айқын мәселе жоқ.')}</p>`}</section>
  ${ms.length ? `<section><h2>${L('Что даст больше всего', 'What helps most', 'Не ең көп пайда береді')}</h2><ol class="meas">${ms.map(x => `<li><span>${x.m.n()}</span><b>+${nf(x.g, 1)}</b></li>`).join('')}</ol><p class="src">${L('Прирост индекса комфорта по коэффициентам модели из статьи. Это ориентир, а не прогноз.', 'Comfort index gain from the paper’s model coefficients. A guide, not a forecast.', 'Мақаладағы модель коэффициенттері бойынша жайлылық индексінің өсімі. Бұл болжам емес, бағдар.')}</p></section>` : ''}
  ${facts.length ? `<section><h2>${L('Район по карте', 'The district on the map', 'Картадағы аудан')}</h2><dl class="facts">${facts.map(f => `<div><dt>${f[0]}</dt><dd>${f[1]}</dd></div>`).join('')}</dl></section>` : ''}
  <section><h2>${L('Сравнить', 'Compare', 'Салыстыру')}</h2><select id="cmpSel" class="sel" aria-label="${L('Район для сравнения', 'District to compare', 'Салыстыруға арналған аудан')}"><option value="-1">${L('Выберите район', 'Choose a district', 'Ауданды таңдаңыз')}</option>${others.map(o => `<option value="${o.i}" ${o.i === cmpI ? 'selected' : ''}>${esc(dl(o))}</option>`).join('')}</select>
  ${cmpI >= 0 ? cmpTable(i, cmpI) : ''}</section>`;
}
function cmpTable(a, b) {
  const A = CITY.ds[a], B = CITY.ds[b];
  const win = (k, x, y) => (k === 'idx' ? (x > y ? 0 : x < y ? 1 : -1) : BAD[k] ? (x < y ? 0 : x > y ? 1 : -1) : x > y ? 0 : x < y ? 1 : -1);
  const rows = [['idx', L('Комфорт', 'Comfort', 'Жайлылық'), A.idx, B.idx, v => nf(v, 0)], ...MK.map(k => [k, MET[k].n(), A[k], B[k], v => fmv(k, v)])];
  return `<table class="cmp"><thead><tr><th></th><th>${esc(dl(A))}</th><th>${esc(dl(B))}</th></tr></thead><tbody>${rows.map(([k, n, x, y, f]) => { const w = win(k, x, y); return `<tr><td>${n}</td><td class="${w === 0 ? 'w' : ''}">${f(x)}</td><td class="${w === 1 ? 'w' : ''}">${f(y)}</td></tr>`; }).join('')}</tbody></table>`;
}

// ranking order for the chosen column: dir 1 puts the best district first
function rankRows() {
  const { k, dir } = S.rk, v = d => (k === 'idx' ? d.idx : d[k]), good = k === 'idx' ? 1 : BAD[k] ? -1 : 1;
  return CITY.ds.slice().sort((a, b) => (v(b) - v(a)) * good * dir || b.idx - a.idx);
}
function rankSort(k) {
  if (k !== 'idx' && !MK.includes(k)) return;
  S.rk = S.rk.k === k ? { k, dir: -S.rk.dir } : { k, dir: 1 };
  renderPanel();
}
// light cell tint on the comfort scale: teal where the district does well, brick where it does badly
const tintOf = (k, d) => { const c = hex2(ramp(RAMP.idx, norm(k, d[k], CITY.bounds))); return rgb2hex(c.map(x => x + (255 - x) * 0.7)); };
// index chip: the comfort colour with white or dark digits, whichever reads better
const ixStyle = d => { const c = lensHex('idx', d); return `--c:${c};color:${contrast(c, '#FFFFFF') >= 3 ? '#FFFFFF' : '#121A21'}`; };
const SHORT = { pm: () => L('Воздух', 'Air', 'Ауа'), green: () => L('Зелень', 'Green', 'Жасыл'), lst: () => L('Жара', 'Heat', 'Ыстық'), transit: () => L('Трансп.', 'Transit', 'Көлік'), dens: () => L('Застр.', 'Built', 'Құрылыс') };
function rankView() {
  const A = rankRows(), { k: sk, dir } = S.rk;
  const aria = k => { if (k !== sk) return 'none'; const good = k === 'idx' ? 1 : BAD[k] ? -1 : 1; return good * dir > 0 ? 'descending' : 'ascending'; };
  const head = (k, n, u, title) => `<th data-k="${k}" aria-sort="${aria(k)}"${title ? ` title="${esc(title)}"` : ''}><button type="button" data-act="rsort:${k}" class="${k === sk ? 'on' : ''}"><span>${n}${u ? `<small>${esc(u)}</small>` : ''}</span><svg class="i sa" viewBox="0 0 24 24" aria-hidden="true"><path d="${k === sk && aria(k) === 'ascending' ? 'M7 14l5-5 5 5' : 'M7 10l5 5 5-5'}"/></svg></button></th>`;
  const what = sk === 'idx' ? L('по индексу комфорта', 'by comfort index', 'жайлылық индексі бойынша') : L(`по показателю «${MET[sk].n()}»`, `by ${MET[sk].n().toLowerCase()}`, `«${MET[sk].n()}» көрсеткіші бойынша`);
  return `<header class="ph"><h1>${L('Рейтинг районов', 'District ranking', 'Аудандар рейтингі')}</h1><p class="sub">${L(`Сейчас ${what}. Нажмите на заголовок столбца, чтобы отсортировать, и на район, чтобы открыть его на карте.`, `Sorted ${what}. Tap a column header to sort and a district to open it on the map.`, `Қазір ${what} сұрыпталған. Сұрыптау үшін баған тақырыбын, картада ашу үшін ауданды басыңыз.`)}</p></header>
  <div class="scroll"><table class="rank${sk === 'idx' ? '' : ' srt'}"><thead><tr><th class="rn">#</th><th class="nm">${L('Район', 'District', 'Аудан')}</th>${head('idx', L('Индекс', 'Index', 'Индекс'), '', '')}${MK.map(k => head(k, MET[k].n(), MET[k].u(), MET[k].full())).join('')}</tr></thead><tbody>
  ${A.map((d, r) => `<tr data-act="pick:${d.i}" tabindex="0"${d.i === S.sel ? ' class="cur" aria-current="true"' : ''}><td class="rn">${r + 1}</td><td class="nm" data-r="${r + 1}">${esc(dl(d))}</td><td class="ixc"><b class="ix" style="${ixStyle(d)}">${nf(d.idx, 0)}</b></td>${MK.map(k => `<td class="mv${k === sk ? ' on' : ''}" data-l="${esc(SHORT[k]())}" style="background-color:${tintOf(k, d)}">${MET[k].rel ? sg(d[k], MET[k].d) : nf(d[k], MET[k].d)}</td>`).join('')}</tr>`).join('')}
  </tbody></table></div>
  <p class="src">${L('Воздух — PM2.5 в мкг/м³ (модель). Жара — отклонение температуры поверхности от среднего по городу, °C (Landsat). Зелень — % площади с растительностью (Landsat). Транспорт и застройка — % по карте OpenStreetMap.', 'Air is PM2.5 in µg/m³ (model). Heat is the surface temperature deviation from the city mean, °C (Landsat). Greenery is % of area with vegetation (Landsat). Transit and built-up land are % from OpenStreetMap.', 'Ауа — PM2.5, мкг/м³ (модель). Ыстық — жер беті температурасының қала орташасынан ауытқуы, °C (Landsat). Жасыл желек — өсімдігі бар аумақтың %-ы (Landsat). Көлік пен құрылыс — OpenStreetMap картасы бойынша %.')}</p>`;
}

function anaView() {
  const c = corrStat(S.cor.x, S.cor.y), opt = sel => MK.map(k => `<option value="${k}" ${k === sel ? 'selected' : ''}>${MET[k].n()}</option>`).join('');
  const base = CITY.ds.map(d => comfort(d, W0)), cur = CITY.ds.map(d => d.idx), rho = spearman(base, cur);
  const wsum = MK.reduce((s, k) => s + S.w[k], 0) || 1;
  const dir = c.r < 0 ? L('отрицательная', 'negative', 'теріс') : L('положительная', 'positive', 'оң');
  return `<header class="ph"><h1>${L('Анализ', 'Analysis', 'Талдау')}</h1><p class="sub">${L('Связи между показателями районов и устойчивость рейтинга.', 'Links between district indicators and how stable the ranking is.', 'Аудан көрсеткіштері арасындағы байланыстар және рейтингтің тұрақтылығы.')}</p></header>
  <section><h2>${L('Связь двух показателей', 'Link between two indicators', 'Екі көрсеткіштің байланысы')}</h2>
  <div class="row2"><label>${L('По горизонтали', 'Horizontal', 'Көлденеңінен')}<select class="sel" id="corX">${opt(S.cor.x)}</select></label><label>${L('По вертикали', 'Vertical', 'Тігінен')}<select class="sel" id="corY">${opt(S.cor.y)}</select></label></div>
  <svg id="scat" class="scat" role="img" aria-label="${L('Диаграмма рассеяния', 'Scatter plot', 'Шашырау диаграммасы')}"></svg>
  <p class="big">r = ${nf(c.r, 2)} <span>n = ${c.n}${isFinite(c.p) ? `, p = ${c.p < 0.001 ? '< 0,001' : nf(c.p, 3)}` : ''}</span></p>
  <p>${L(`${rStrength(c.r)[0].toUpperCase() + rStrength(c.r).slice(1)} ${Math.abs(c.r) >= 0.2 ? dir + ' ' : ''}связь.`, `${rStrength(c.r)[0].toUpperCase() + rStrength(c.r).slice(1)} ${Math.abs(c.r) >= 0.2 ? dir + ' ' : ''}link.`, `${rStrength(c.r)[0].toUpperCase() + rStrength(c.r).slice(1)} ${Math.abs(c.r) >= 0.2 ? dir + ' ' : ''}байланыс.`)}${isFinite(c.lo) ? ` ${L('95% интервал', '95% interval', '95% аралық')}: ${nf(c.lo, 2)}…${nf(c.hi, 2)}.` : ''}</p>
  ${c.n < 10 ? `<p class="warn">${L(`Районов всего ${c.n}: при n < 10 корреляция неустойчива. Считайте её подсказкой для проверки, а не выводом.`, `Only ${c.n} districts: with n < 10 a correlation is unstable. Treat it as a hint to check, not a conclusion.`, `Барлығы ${c.n} аудан: n < 10 болғанда корреляция тұрақсыз. Оны қорытынды емес, тексеруге арналған кеңес деп есептеңіз.`)}</p>` : ''}
  ${MET[S.cor.x].src === 'model' || MET[S.cor.y].src === 'model' ? `<p class="src">${L('Воздух и жара — оценки модели, построенные из застройки и зелени. Их связь с этими показателями частично заложена в модель.', 'Air and heat are model estimates built from built-up land and greenery, so part of their link with those indicators comes from the model itself.', 'Ауа мен ыстық — құрылыс пен жасыл желектен құрылған модель бағалары. Олардың осы көрсеткіштермен байланысы ішінара модельге енгізілген.')}</p>` : ''}</section>
  <section><h2>${L('Веса индекса комфорта', 'Comfort index weights', 'Жайлылық индексінің салмақтары')}</h2>
  <div class="wts">${MK.map(k => `<label><span>${MET[k].n()}</span><input type="range" min="0" max="60" step="5" value="${Math.round(S.w[k] * 100)}" data-w="${k}" aria-label="${MET[k].n()}"><b id="wv-${k}">${nf((100 * S.w[k]) / wsum, 0)}%</b></label>`).join('')}</div>
  <p>${L('Совпадение с рейтингом при весах из статьи', 'Agreement with the ranking under the paper’s weights', 'Мақаладағы салмақтармен рейтингтің сәйкестігі')}: <b>ρ = ${nf(rho, 2)}</b>. ${rho > 0.9 ? L('Рейтинг почти не зависит от выбора весов.', 'The ranking barely depends on the weights.', 'Рейтинг салмақтарды таңдауға дерлік тәуелді емес.') : rho > 0.6 ? L('Порядок районов немного меняется.', 'The order of districts shifts a little.', 'Аудандардың реті сәл өзгереді.') : L('Порядок районов сильно зависит от весов.', 'The order depends strongly on the weights.', 'Аудандардың реті салмақтарға қатты тәуелді.')}</p>
  <button type="button" class="btn" data-act="wreset">${ico('reset')}${L('Веса из статьи: 30, 20, 20, 15, 15', 'Paper weights: 30, 20, 20, 15, 15', 'Мақаладағы салмақтар: 30, 20, 20, 15, 15')}</button></section>
  <section><h2>${L('Как считается', 'How it is calculated', 'Қалай есептеледі')}</h2>
  <ul class="meth">
  <li>${L('<b>Зелень</b>: доля ячеек 50×50 м, где летний вегетационный индекс NDVI по снимкам Landsat 8 и 9 выше 0,4.', '<b>Greenery</b>: share of 50×50 m cells where the summer NDVI from Landsat 8 and 9 is above 0.4.', '<b>Жасыл желек</b>: Landsat 8 және 9 суреттері бойынша жазғы NDVI вегетациялық индексі 0,4-тен жоғары 50×50 м ұяшықтардың үлесі.')}</li>
  <li>${L('<b>Транспорт</b>: доля площади зданий в 400 м от остановки.', '<b>Transit</b>: share of building footprint within 400 m of a stop.', '<b>Көлік</b>: аялдамадан 400 м радиустағы ғимараттар ауданының үлесі.')}</li>
  <li>${L('<b>Застройка</b>: доля площади района под зданиями.', '<b>Built-up</b>: share of district land covered by buildings.', '<b>Құрылыс</b>: аудан аумағының ғимараттар алып жатқан үлесі.')}</li>
  <li>${L('<b>Воздух</b>: 23,4 мкг/м³ (среднее по стране, IQAir 2025), распределённые по районам по доле частных домов, промзон и плотности застройки.', '<b>Air</b>: 23.4 µg/m³ (national mean, IQAir 2025) distributed across districts by the share of private houses, industry and built-up density.', '<b>Ауа</b>: 23,4 мкг/м³ (ел бойынша орташа, IQAir 2025), аудандарға жеке үйлердің, өнеркәсіп аймақтарының үлесі мен құрылыс тығыздығы бойынша бөлінген.')}</li>
  <li>${L('<b>Жара</b>: средняя температура поверхности района по 6 безоблачным снимкам Landsat за июнь–август 2025 минус среднее по городу. Снимки выровнены по медиане, чтобы разные дни были сопоставимы.', '<b>Heat</b>: mean land surface temperature of the district from 6 cloud-free Landsat scenes of June–August 2025 minus the city mean. Scenes are aligned by their medians so different days are comparable.', '<b>Ыстық</b>: 2025 жылғы маусым–тамыздағы бұлтсыз 6 Landsat суреті бойынша аудан жер бетінің орташа температурасы минус қала орташасы. Әр күнді салыстыруға болатындай, суреттер медиана бойынша теңестірілген.')}</li>
  <li>${L('<b>Индекс</b>: показатели приводятся к шкале 0–1 внутри города (для воздуха, жары и застройки шкала обратная) и складываются с весами.', '<b>Index</b>: indicators are scaled 0–1 within the city (reversed for air, heat and built-up land) and summed with the weights.', '<b>Индекс</b>: көрсеткіштер қала ішінде 0–1 шкаласына келтіріледі (ауа, ыстық және құрылыс үшін шкала кері) және салмақтарымен қосылады.')}</li></ul></section>`;
}
// text width and font metrics for chart labels (one shared canvas)
let MCTX = null;
function textBox(s, font) {
  if (!MCTX) MCTX = document.createElement('canvas').getContext('2d');
  MCTX.font = font;
  const m = MCTX.measureText(s), asc = m.fontBoundingBoxAscent || 11, desc = m.fontBoundingBoxDescent || 3;
  return { w: m.width, asc, h: asc + desc };
}
// round tick values (1, 2, 2.5 or 5 × 10^k) inside [a, b]: the step whose count is nearest n, never fewer than 3
function niceTicks(a, b, n = 4) {
  const e = Math.floor(Math.log10((b - a || 1) / n));
  let best = null;
  for (let k = e - 1; k <= e + 1; k++) for (const m of [1, 2, 2.5, 5]) {
    const st = m * 10 ** k, c = Math.floor(b / st + 1e-9) - Math.ceil(a / st - 1e-9) + 1;
    if (c >= 3 && (!best || Math.abs(c - n) < best.sc || (Math.abs(c - n) === best.sc && st > best.st))) best = { st, sc: Math.abs(c - n) };
  }
  const step = best ? best.st : (b - a) / 2 || 1, out = [];
  for (let v = Math.ceil(a / step - 1e-9) * step; v <= b + 1e-9; v += step) out.push(+v.toFixed(10));
  let d = 0;
  while (d < 3 && Math.abs(Math.round(step * 10 ** d) - step * 10 ** d) > 1e-6) d++;
  return { ticks: out, d };
}
let scatRO = null;
function drawScatter() {
  const svg = $('#scat');
  if (!svg) return;
  if (!scatRO && typeof ResizeObserver === 'function') scatRO = new ResizeObserver(es => { const el = es[0].target; if (el.isConnected && Math.abs(el.clientWidth - (+el.dataset.w || 0)) > 2) drawScatter(); });
  if (scatRO && !svg.dataset.obs) { scatRO.disconnect(); scatRO.observe(svg); svg.dataset.obs = '1'; }
  const c = corrStat(S.cor.x, S.cor.y), W = svg.clientWidth || 320, H = Math.round(clamp(W * 0.74, 220, 300)), p = { l: 52, r: 14, t: 14, b: 46 };
  svg.dataset.w = W;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.style.height = H + 'px';
  const xs = c.x, ys = c.y, x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const px = x0 - (x1 - x0) * 0.08 || x0 - 1, qx = x1 + (x1 - x0) * 0.08 || x1 + 1, py = y0 - (y1 - y0) * 0.1 || y0 - 1, qy = y1 + (y1 - y0) * 0.1 || y1 + 1;
  const X = v => p.l + ((v - px) / (qx - px)) * (W - p.l - p.r), Y = v => H - p.b - ((v - py) / (qy - py)) * (H - p.t - p.b);
  const tx = niceTicks(px, qx, W < 360 ? 3 : 4), ty = niceTicks(py, qy, 4), mx = MET[S.cor.x], my = MET[S.cor.y];
  const fmt = (k, v, d) => (MET[k].rel && Math.abs(v) > 1e-9 ? sg(v, d) : nf(v, d));
  let h = `<defs><clipPath id="scl"><rect x="${p.l}" y="${p.t}" width="${W - p.l - p.r}" height="${H - p.t - p.b}"/></clipPath></defs>`;
  ty.ticks.forEach(v => { h += `<line x1="${p.l}" x2="${W - p.r}" y1="${Y(v)}" y2="${Y(v)}" class="gr"/><text x="${p.l - 8}" y="${Y(v) + 4}" text-anchor="end" class="ax">${fmt(S.cor.y, v, ty.d)}</text>`; });
  tx.ticks.forEach(v => { h += `<line x1="${X(v)}" x2="${X(v)}" y1="${p.t}" y2="${H - p.b}" class="gr"/><text x="${X(v)}" y="${H - p.b + 16}" text-anchor="middle" class="ax">${fmt(S.cor.x, v, tx.d)}</text>`; });
  const axt = m => esc(m.n()) + (m.u() ? ', ' + esc(m.u()) : '');
  h += `<text x="${p.l + (W - p.l - p.r) / 2}" y="${H - 8}" text-anchor="middle" class="al">${axt(mx)}</text>`;
  h += `<text transform="rotate(-90)" x="${-(p.t + (H - p.t - p.b) / 2)}" y="14" text-anchor="middle" class="al">${axt(my)}</text>`;
  h += `<line x1="${X(px)}" y1="${Y(c.icpt + c.slope * px)}" x2="${X(qx)}" y2="${Y(c.icpt + c.slope * qx)}" class="fit" clip-path="url(#scl)"/>`;
  // dots first (with a larger invisible hit area), then labels placed in clear space around their dot
  const pts = CITY.ds.map((d, i) => ({ d, i, cx: X(xs[i]), cy: Y(ys[i]), r: S.sel === i ? 7 : 5.5 }));
  // a fingertip needs a 40-px target; a mouse pointer gets a tighter one so near dots stay apart
  const hitR = matchMedia('(pointer: coarse)').matches ? 20 : 13;
  pts.forEach(q => { h += `<circle cx="${q.cx}" cy="${q.cy}" r="${q.r}" class="pt${S.sel === q.i ? ' on' : ''}"/><circle cx="${q.cx}" cy="${q.cy}" r="${hitR}" class="hit" data-act="pick:${q.i}" data-i="${q.i}"><title>${esc(dl(q.d))}</title></circle>`; });
  const font = `500 11.5px Onest, system-ui, sans-serif`, obst = pts.map(q => ({ x: q.cx - q.r - 2, y: q.cy - q.r - 2, w: 2 * q.r + 4, h: 2 * q.r + 4 })), placed = [];
  const free = b => b.x >= p.l + 2 && b.y >= p.t && b.x + b.w <= W - p.r && b.y + b.h <= H - p.b - 2
    && !placed.some(o => b.x < o.x + o.w && o.x < b.x + b.w && b.y < o.y + o.h && o.y < b.y + b.h)
    && !obst.some(o => b.x < o.x + o.w && o.x < b.x + b.w && b.y < o.y + o.h && o.y < b.y + b.h);
  const cx0 = (p.l + W - p.r) / 2, cy0 = (p.t + H - p.b) / 2;
  pts.slice().sort((a, b) => (b.i === S.sel) - (a.i === S.sel) || Math.hypot(b.cx - cx0, b.cy - cy0) - Math.hypot(a.cx - cx0, a.cy - cy0)).forEach(q => {
    const txt = dl(q.d).length > 18 ? dl(q.d).slice(0, 17) + '…' : dl(q.d), m = textBox(txt, font), w = m.w + 1, g = q.r + 4;
    const cand = [[q.cx + g, q.cy - m.h / 2], [q.cx - g - w, q.cy - m.h / 2], [q.cx - w / 2, q.cy - g - m.h], [q.cx - w / 2, q.cy + g],
      [q.cx + g - 2, q.cy - g - m.h + 4], [q.cx - g - w + 2, q.cy - g - m.h + 4], [q.cx + g - 2, q.cy + g - 4], [q.cx - g - w + 2, q.cy + g - 4]];
    for (const [x, y] of cand) {
      const b = { x, y, w, h: m.h };
      if (!free(b)) continue;
      placed.push(b);
      h += `<text x="${x}" y="${y + m.asc}" class="pl${q.i === S.sel ? ' on' : ''}">${esc(txt)}</text>`;
      break;
    }
  });
  svg.innerHTML = h;
}

function dataView() {
  const cu = CUSTOM[S.city] || {};
  return `<header class="ph"><h1>${L('Данные', 'Data', 'Деректер')}</h1><p class="sub">${L('Загрузите свои значения или границы, скачайте отчёт.', 'Upload your own values or boundaries, download a report.', 'Өз мәндеріңізді немесе шекараларыңызды жүктеңіз, есепті жүктеп алыңыз.')}</p></header>
  <section><h2>${L('Свои данные', 'Your data', 'Өз деректеріңіз')}</h2>
  <label class="drop" id="drop"><input type="file" id="file" accept=".csv,.geojson,.json,text/csv,application/json" hidden>${ico('up')}<b>${L('Выберите или перетащите файл', 'Choose or drop a file', 'Файлды таңдаңыз немесе сүйреп әкеліңіз')}</b><span>${L('CSV со значениями по районам или GeoJSON со своими границами зон', 'CSV with district values or GeoJSON with your own zone boundaries', 'Аудан мәндері бар CSV немесе өз аймақ шекаралары бар GeoJSON')}</span></label>
  ${cu.file ? `<p class="okmsg">${esc(cu.file)}${cu.hit != null ? L(`: сопоставлено районов — ${cu.hit}`, `: districts matched — ${cu.hit}`, `: сәйкестендірілген аудандар — ${cu.hit}`) : ''} <button type="button" class="lnk" data-act="clearcsv">${L('Убрать', 'Remove', 'Алып тастау')}</button></p>` : ''}
  <p class="hint">${L('CSV: столбец name и любые из pm25, green, lst, transit, density. Районы сопоставляются по названию. GeoJSON: полигоны в градусах; показатели для каждой зоны посчитаются по карте автоматически.', 'CSV: a name column and any of pm25, green, lst, transit, density. Districts are matched by name. GeoJSON: polygons in degrees; indicators for each zone are computed from the map automatically.', 'CSV: name бағаны және pm25, green, lst, transit, density бағандарының кез келгені. Аудандар атауы бойынша сәйкестендіріледі. GeoJSON: градуспен берілген полигондар; әр аймақтың көрсеткіштері карта бойынша автоматты түрде есептеледі.')}</p>
  <button type="button" class="btn" data-act="tpl">${ico('down')}${L('Шаблон CSV для этого города', 'CSV template for this city', 'Осы қалаға арналған CSV үлгісі')}</button></section>
  <section><h2>${L('Отчёт', 'Report', 'Есеп')}</h2><div class="btns">
  <button type="button" class="btn pri" data-act="report">${ico('down')}${L('Скачать отчёт', 'Download report', 'Есепті жүктеп алу')}</button>
  <button type="button" class="btn" data-act="copy">${ico('copy')}${L('Копировать таблицу', 'Copy table', 'Кестені көшіру')}</button>
  ${E.ok ? `<button type="button" class="btn" data-act="shot">${ico('cam')}${L('Снимок карты', 'Map snapshot', 'Карта суреті')}</button>` : ''}</div></section>
  <section><h2>${L('О проекте', 'About', 'Жоба туралы')}</h2>
  <p>${L('UrbanTwin — цифровой двойник для семи городов Казахстана. Он показывает, как распределены по районам воздух, летний перегрев, зелень и транспорт, и подсказывает, где меры дадут больше эффекта.', 'UrbanTwin is a digital twin for seven cities of Kazakhstan. It shows how air, summer heat, greenery and transit are distributed across districts and suggests where measures will pay off most.', 'UrbanTwin — Қазақстанның жеті қаласының цифрлық егізі. Ол ауа, жазғы қызу, жасыл желек пен көліктің аудандар бойынша қалай бөлінгенін көрсетеді және шаралар қай жерде көбірек нәтиже беретінін ұсынады.')}</p>
  <dl class="facts src2"><div><dt>${L('Карта', 'Map', 'Карта')}</dt><dd>© ${L('участники OpenStreetMap', 'OpenStreetMap contributors', 'OpenStreetMap қатысушылары')}, ODbL; Overture Maps, ${L('выпуск', 'release', 'шығарылым')} 2026-12-16</dd></div><div><dt>${L('Спутник', 'Satellite', 'Серік')}</dt><dd>Landsat 8/9 Collection 2 (USGS), ${L('лето 2025', 'summer 2025', '2025 жылдың жазы')}; Microsoft Planetary Computer</dd></div><div><dt>${L('Рельеф', 'Terrain', 'Жер бедері')}</dt><dd>AWS Terrain Tiles (SRTM ${L('и другие', 'and others', 'және басқалар')})</dd></div><div><dt>${L('Воздух', 'Air', 'Ауа')}</dt><dd>IQAir 2025, ${L('норма ВОЗ 2021', 'WHO 2021 guideline', 'ДДСҰ нормасы, 2021')}${AIRWS ? L(', сейчас — веб-поиск Claude', ', right now: Claude web search', ', қазір — Claude веб-іздеуі') : ''}${LIVE.st === 'live' || LIVE.st === 'cache' ? L(', сейчас — Open-Meteo (CAMS)', ', right now: Open-Meteo (CAMS)', ', қазір — Open-Meteo (CAMS)') : ''}</dd></div><div><dt>${L('Модель', 'Model', 'Модель')}</dt><dd>${L('коэффициенты из статьи проекта UrbanTwin, 2026', 'coefficients from the UrbanTwin project paper, 2026', 'UrbanTwin жобасы мақаласының коэффициенттері, 2026')}</dd></div></dl></section>`;
}

// ---------------- welcome ----------------
function showWelcome() {
  const w = $('#welcome');
  w.innerHTML = `<div class="wcard" role="dialog" aria-modal="true" aria-labelledby="wt">
  <div class="wbrand"><svg class="lgo" viewBox="0 0 79 96" aria-hidden="true"><use href="#utlogo"/></svg><span class="wm">Urban<b>Twin</b></span></div>
  <h1 id="wt">${L('Воздух, жара и зелень районов на настоящей карте города', 'Air, heat and greenery of every district on the real city map', 'Аудандардың ауасы, ыстығы мен жасыл желегі — қаланың нақты картасында')}</h1>
  <p>${L('Семь городов Казахстана в 3D: настоящие улицы, здания и рельеф, а жара и зелень — по снимкам спутника Landsat. Выберите, кто вы, и мы начнём с главного для вас.', 'Seven cities of Kazakhstan in 3D with real streets, buildings and terrain, and heat and greenery from Landsat satellite images. Tell us who you are and we will start with what matters to you.', 'Қазақстанның жеті қаласы 3D-де: нақты көшелер, ғимараттар мен жер бедері, ал ыстық пен жасыл желек — Landsat серігінің суреттері бойынша. Кім екеніңізді таңдаңыз, біз сіз үшін ең маңыздысынан бастаймыз.')}</p>
  <div class="roles">${ROLES.map(r => `<button type="button" data-act="role:${r.k}"><b>${r.n()}</b><span>${r.d()}</span></button>`).join('')}</div>
  <button type="button" class="lnk" data-act="role:skip">${L('Просто посмотреть город', 'Just explore the city', 'Қаланы жай қарау')}</button>
  <span id="wload">${CITY ? L('Карта готова', 'The map is ready', 'Карта дайын') : L('Загружаю карту…', 'Loading the map…', 'Карта жүктелуде…')}</span></div>`;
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
  $('#lbar').style.transform = `scaleX(${clamp(frac, 0, 1).toFixed(3)})`;
}
// ---------------- intro ----------------
// the intro lasts until its city is drawn and held a moment: INTRO.end ms after it began (src/intro.js)
const INTRO = window.__utIntro || { t0: 0, skip: 0 }, INTRO_MIN = INTRO.end || 2300;
let INTRO_OUT = false, INTRORISE = 0, LASTP = null;
function introState() { return !$('#intro') ? 'done' : INTRO_OUT ? 'out' : 'on'; }
function introKill() { const i = $('#intro'); if (i) i.remove(); INTRO_OUT = false; document.body.classList.remove('brand-wait'); }
// ends once the map is ready (or the welcome covers it) and the drawing has had its moment
function introTry() {
  if (introState() !== 'on') return;
  const left = INTRO_MIN - (performance.now() - INTRO.t0);
  if (left > 0) setTimeout(() => introEnd(false), left); else introEnd(false);
}
function introEnd(fast) {
  const i = $('#intro');
  if (!i || INTRO_OUT) return;
  INTRO_OUT = true;
  const lg = i.querySelector('.ilogo'), b = $('.brand .lgo'), wm = i.querySelector('.iwm'), bw = $('.brand .wm');
  // the logo lands on the one in the top bar
  if (!fast && lg && b) {
    const r = lg.getBoundingClientRect(), t = b.getBoundingClientRect();
    if (t.width && r.width) lg.style.transform = `translate(${t.left + t.width / 2 - (r.left + r.width / 2)}px,${t.top + t.height / 2 - (r.top + r.height / 2)}px) scale(${t.height / r.height})`;
  }
  // and the wordmark on the bar's wordmark; where the bar shows only the logo (phones), it fades
  if (!fast && wm) {
    if (wm.getAnimations) wm.getAnimations().forEach(a => a.cancel());
    const r = wm.getBoundingClientRect(), t = bw && bw.getBoundingClientRect();
    if (t && t.width && r.height) wm.style.transform = `translate(${t.left + t.width / 2 - (r.left + r.width / 2)}px,${t.top + t.height / 2 - (r.top + r.height / 2)}px) scale(${parseFloat(getComputedStyle(bw).fontSize) / parseFloat(getComputedStyle(wm).fontSize)})`;
    else wm.classList.add('gone');
  }
  i.classList.add('out');
  if (fast) i.classList.add('fast');
  // the bar's own logo and wordmark wait under the flying ones until they land, so there are never two of each
  else document.body.classList.add('brand-wait');
  document.body.classList.add('ui-in');
  if (INTRORISE) { riseIn(INTRORISE); INTRORISE = 0; }
  // still loading and no welcome over the map: the usual loading card takes over
  if (E.ready !== S.city && $('#welcome').hidden && LASTP) setLoading(LASTP[0], LASTP[1]);
  setTimeout(() => {
    // nothing of the intro keeps running once it is gone: its animations and the worker that draws the lines
    if (i.getAnimations) i.getAnimations({ subtree: true }).forEach(a => a.cancel());
    if (INTRO.kill) INTRO.kill();
    i.remove(); INTRO_OUT = false;
    document.body.classList.remove('brand-wait');
  }, fast ? 320 : 780);
  setTimeout(() => document.body.classList.remove('ui-in'), 1800);
}
window.__utIntroEnd = introEnd;
if (INTRO.skip && $('#intro')) setTimeout(() => introEnd(true), 0);
function hideLoading() { const l = $('#loading'); l.classList.add('done'); setTimeout(() => { l.hidden = true; l.classList.remove('done'); }, 400); }

// ---------------- map interaction ----------------
// local satellite value under the pointer (heat and greenery lenses)
function localSat(g) {
  if (!g || !CITY || !CITY.C || !CITY.C.sat || (S.lens !== 'lst' && S.lens !== 'green')) return '';
  const s = satAt(CITY.C.sat, g[0], g[1]);
  if (!s) return '';
  return S.lens === 'lst' ? L(`здесь ≈ ${nf(s.lst, 0)} °C`, `here ≈ ${nf(s.lst, 0)} °C`, `мұнда ≈ ${nf(s.lst, 0)} °C`) : L(`здесь NDVI ${nf(s.ndvi, 2)}`, `here NDVI ${nf(s.ndvi, 2)}`, `мұнда NDVI ${nf(s.ndvi, 2)}`);
}
function onMapClick(i, g) {
  if (tourEatsTap()) return;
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
// a district under the mouse (or keyboard focus) in the card: the same outline as a hover on the map
let PHOV = -1;
function panelHover(i) {
  if (i === PHOV) return;
  PHOV = i;
  E.hoverD = i;
  setOutline('hov', i === S.sel ? -1 : i);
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
  updOff(); fitLens();
  if (fly && E.ok) flyDistrict(i);
  saveState(); syncHash();
}
function unselect() {
  S.sel = -1; S.cmp = -1;
  renderPanel(); apply3D();
  saveState(); syncHash();
}
// quiet: the idle tour shows a layer without making it the saved choice or the link's
function setLens(k, quiet) {
  if (!LENS.some(l => l.k === k)) return;
  S.lens = k;
  renderLens(); renderPanel(); apply3D(); updOff();
  if (!quiet) { saveState(); syncHash(); }
}

// ---------------- links: #city[-district][-layer] ----------------
const ARTURL = 'https://claude.ai/artifact/FToAs7h3mFDYzfSAdoGpMF';
let SLUGS = null, HASHSET = null;
const hashNow = () => { const h = location.hash.slice(1); try { return decodeURIComponent(h); } catch (e) { return h; } };
// ASCII names of the districts, unique within the city; none ends with a layer name, so links parse one way
function slugs() {
  if (!CITY) return [];
  if (SLUGS && SLUGS.city === CITY) return SLUGS.s;
  const used = new Set();
  const s = CITY.ds.map(d => {
    let b = translit(d.en || d.label || d.ru).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'd' + (d.i + 1);
    if (LENS.some(l => b === l.k || b.endsWith('-' + l.k))) b += '-z';
    let x = b, n = 1;
    while (used.has(x)) x = b + '-' + ++n;
    used.add(x);
    return x;
  });
  SLUGS = { city: CITY, s };
  return s;
}
function hashOf() {
  const p = [S.city];
  if (CITY && CITY.id === S.city && S.sel >= 0 && CITY.ds[S.sel]) p.push(slugs()[S.sel]);
  if (S.lens && S.lens !== 'idx') p.push(S.lens);
  return p.join('-');
}
function syncHash() {
  const h = hashOf();
  HASHSET = h;
  if (hashNow() === h) return;
  try { location.replace('#' + h); } catch (e) { /* the address cannot change here */ }
}
function parseHash(h) {
  let t;
  try { t = decodeURIComponent(String(h || '').replace(/^#/, '')).toLowerCase().split('-').filter(Boolean); } catch (e) { return null; }
  if (!t.length || !CITIES.some(c => c.id === t[0])) return null;
  const city = t.shift();
  const lens = t.length && LENS.some(l => l.k === t[t.length - 1]) ? t.pop() : 'idx';
  return { city, slug: t.join('-'), lens };
}
async function applyHash(h) {
  const p = parseHash(h);
  if (!p) return false;
  if (!$('#welcome').hidden) hideWelcome();
  if (p.city !== S.city || !CITY) {
    S.lens = p.lens;
    renderLens();
    await switchCity(p.city);
    if (!CITY || CITY.id !== p.city) return false;
  } else if (S.lens !== p.lens) setLens(p.lens);
  const i = p.slug ? slugs().indexOf(p.slug) : -1;
  if (i >= 0) { if (S.sel !== i) selectD(i); } else if (S.sel >= 0) unselect();
  syncHash();
  return true;
}
function onHashChange() {
  const h = hashNow();
  if (h && h !== HASHSET) applyHash(h);
}
// Share: Claude's own share panel where it is offered, otherwise copy the link
// (the artifact's address inside Claude, the page's own address on the website)
let UI = null, UISH = null, UIST = null;
function shareLink() {
  if (UISH && UIST && !isPhone()) { UISH.set({ open: !UIST.open }); return; }
  const url = (inClaude() ? ARTURL : location.href.split('#')[0]) + '#' + hashOf(), fail = () => toast(url, 8000, true);
  // a phone has its own list of apps to share with; closing it is not an error
  if (navigator.share && !inClaude() && matchMedia('(pointer:coarse)').matches) {
    navigator.share({ title: 'UrbanTwin · ' + (CITY && S.sel >= 0 && CITY.ds[S.sel] ? dn(CITY.ds[S.sel]) + ', ' : '') + cn(cityById(S.city)), url }).catch(e => { if (!e || e.name !== 'AbortError') copyLink(url, fail); });
    return;
  }
  copyLink(url, fail);
}
function copyLink(url, fail) {
  try { navigator.clipboard.writeText(url).then(() => toast(L('Ссылка скопирована. Она откроет этот город, район и слой.', 'Link copied. It opens this city, district and layer.', 'Сілтеме көшірілді. Ол осы қаланы, ауданды және қабатты ашады.')), fail); } catch (e) { fail(); }
}

// ---------------- uploads ----------------
async function handleFile(f) {
  if (!f) return;
  try {
    const txt = await f.text(), name = f.name.slice(0, 80);
    if (/\.(geo)?json$/i.test(name) || /^\s*\{/.test(txt)) {
      const zones = parseGeoJSON(txt, E.C.meta);
      CUSTOM[S.city] = { zones, file: name };
      toast(L('Считаю показатели для ваших зон по карте…', 'Computing indicators for your zones from the map…', 'Аймақтарыңыздың көрсеткіштерін карта бойынша есептеймін…'));
      await rebuildCity(true);
      toast(L(`Готово: ${zones.length} ${plural(zones.length, 'зона', 'зоны', 'зон')} из файла ${name}`, `Done: ${zones.length} zones from ${name}`, `Дайын: ${name} файлынан ${zones.length} аймақ`));
    } else {
      const rows = parseCSV(txt);
      CUSTOM[S.city] = { rows, file: name };
      await rebuildCity(false);
      const hit = CUSTOM[S.city].hit || 0;
      toast(hit ? L(`Загружено: сопоставлено районов — ${hit} из ${rows.length}`, `Loaded: ${hit} of ${rows.length} districts matched`, `Жүктелді: ${rows.length} ішінен ${hit} аудан сәйкестендірілді`) : L('Ни одно название не совпало с районами города. Проверьте столбец name.', 'No names matched the city districts. Check the name column.', 'Бірде-бір атау қала аудандарымен сәйкес келмеді. name бағанын тексеріңіз.'));
    }
  } catch (e) {
    toast(L('Не получилось прочитать файл: ', 'Could not read the file: ', 'Файлды оқу мүмкін болмады: ') + (e && e.message ? e.message : e), 6000);
  }
}
function csvTemplate() {
  return 'name,pm25,green,lst,transit,density\n' + CITY.ds.map(d => [dn(d).replace(/,/g, ' '), d.pm.toFixed(1), d.green.toFixed(1), d.lst.toFixed(1), d.transit.toFixed(0), d.dens.toFixed(1)].join(',')).join('\n') + '\n';
}
function tableText() {
  const head = [L('Район', 'District', 'Аудан'), L('Индекс', 'Index', 'Индекс'), 'PM2.5', L('Зелень %', 'Greenery %', 'Жасыл желек %'), L('Жара °C', 'Heat °C', 'Ыстық °C'), L('Транспорт %', 'Transit %', 'Көлік %'), L('Застройка %', 'Built-up %', 'Құрылыс %')];
  return [head.join('\t'), ...CITY.ds.slice().sort((a, b) => b.idx - a.idx).map(d => [dn(d), d.idx.toFixed(0), d.pm.toFixed(1), d.green.toFixed(1), d.lst.toFixed(1), d.transit.toFixed(0), d.dens.toFixed(1)].join('\t'))].join('\n');
}
function reportHTML() {
  const cfg = cityById(S.city), A = CITY.ds.slice().sort((a, b) => b.idx - a.idx), date = new Date().toLocaleDateString(loc());
  const rows = A.map((d, r) => `<tr><td>${r + 1}</td><td>${esc(dn(d))}</td><td><b>${nf(d.idx, 0)}</b></td>${MK.map(k => `<td>${fmv(k, d[k])}</td>`).join('')}<td>${esc(diagnose(d).map(x => PROB[x.k].n(x.s)).join(', ') || '—')}</td></tr>`).join('');
  return `<!DOCTYPE html><html lang="${S.lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>UrbanTwin — ${esc(cn(cfg))}</title>
<style>body{font:15px/1.5 system-ui,sans-serif;color:#121A21;max-width:980px;margin:40px auto;padding:0 20px}h1{font-size:30px;margin:0 0 4px}table{border-collapse:collapse;width:100%;margin:18px 0}th,td{border-bottom:1px solid #E3E6E3;padding:8px 6px;text-align:left;vertical-align:top}th{font-weight:600;color:#56616B}.mu{color:#56616B}</style></head><body>
<h1>UrbanTwin: ${esc(cn(cfg))}</h1><p class="mu">${L('Отчёт от', 'Report of', 'Есеп күні:')} ${date}. ${L('Карта: © участники OpenStreetMap, Overture Maps. Жара и зелень: Landsat 8/9, лето 2025. Воздух по районам — оценка модели.', 'Map: © OpenStreetMap contributors, Overture Maps. Heat and greenery: Landsat 8/9, summer 2025. District air is a model estimate.', 'Карта: © OpenStreetMap қатысушылары, Overture Maps. Ыстық пен жасыл желек: Landsat 8/9, 2025 жылдың жазы. Аудандар бойынша ауа — модель бағасы.')}</p>
<table><thead><tr><th>#</th><th>${L('Район', 'District', 'Аудан')}</th><th>${L('Индекс', 'Index', 'Индекс')}</th>${MK.map(k => `<th>${MET[k].n()}</th>`).join('')}<th>${L('Проблемы', 'Problems', 'Мәселелер')}</th></tr></thead><tbody>${rows}</tbody></table>
<p class="mu">${L('Индекс комфорта 0–100: веса', 'Comfort index 0–100, weights', 'Жайлылық индексі 0–100: салмақтар')} ${MK.map(k => MET[k].n() + ' ' + Math.round(S.w[k] * 100)).join(', ')}. ${L('Среднегодовой PM2.5 в Казахстане — 23,4 мкг/м³ (IQAir 2025), норма ВОЗ — 5 мкг/м³.', 'Kazakhstan annual PM2.5 mean 23.4 µg/m³ (IQAir 2025), WHO guideline 5 µg/m³.', 'Қазақстандағы жылдық орташа PM2.5 — 23,4 мкг/м³ (IQAir 2025), ДДСҰ нормасы — 5 мкг/м³.')}</p></body></html>`;
}
let DL = null, SAMPLE = null;
async function saveFile(name, data, type) {
  if (DL) {
    try { await DL.save({ filename: name, data: new Blob([data], { type }) }); toast(L('Файл сохранён: ', 'File saved: ', 'Файл сақталды: ') + name); return; }
    catch (e) { if (e && e.code && /declin|cancel|abort/i.test(e.code + ' ' + (e.message || ''))) return; }
  }
  try {
    const a = document.createElement('a');
    a.href = typeof data === 'string' && data.startsWith('data:') ? data : URL.createObjectURL(new Blob([data], { type }));
    a.download = name; document.body.appendChild(a); a.click(); a.remove();
    toast(L('Скачивание началось: ', 'Download started: ', 'Жүктеу басталды: ') + name);
  } catch (e) { toast(L('Скачивание недоступно в этом окне. Используйте копирование таблицы.', 'Downloads are unavailable here. Use Copy table instead.', 'Бұл терезеде жүктеу қолжетімсіз. Кестені көшіруді пайдаланыңыз.')); }
}
async function copyText(t) {
  try { await navigator.clipboard.writeText(t); toast(L('Таблица скопирована', 'Table copied', 'Кесте көшірілді')); }
  catch (e) { toast(L('Не удалось скопировать в этом окне', 'Copying is not available here', 'Бұл терезеде көшіру мүмкін болмады')); }
}
