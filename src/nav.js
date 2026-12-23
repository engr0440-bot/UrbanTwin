// ============ getting around: where am I, how to move the map, keys and names of the buttons, the phone's Back ============

// ---------------- where am I ----------------
// The browser gives the place only after the person agrees. It is used right here, on the device, and sent nowhere.
const ME = { el: null, x: 0, y: 0, z: 0, city: '' };
const kmTo = (lat, lon, c) => { const r = Math.PI / 180, x = (lon - c.lon) * r * Math.cos(((lat + c.lat) / 2) * r), y = (lat - c.lat) * r; return 6371 * Math.hypot(x, y); };
function locateMe() {
  const b = $('#mapbtns [data-act="locate"]'), busy = on => b.setAttribute('aria-busy', String(on));
  if (b.getAttribute('aria-busy') === 'true') return;
  busy(true);
  navigator.geolocation.getCurrentPosition(p => { busy(false); foundMe(p.coords.longitude, p.coords.latitude, p.coords.accuracy); }, e => {
    busy(false);
    toast(e.code === 1 ? L('Геопозиция выключена. Разрешите её для этого сайта в настройках браузера.', 'Location is off. Allow it for this site in the browser settings.', 'Геолокация өшірулі. Браузер баптауларында осы сайтқа рұқсат беріңіз.')
      : L('Не получилось определить место. Попробуйте ещё раз.', 'Could not find your location. Please try again.', 'Орныңызды анықтау мүмкін болмады. Қайталап көріңіз.'), 5000);
  }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
}
async function foundMe(lon, lat, acc) {
  const { c, km } = CITIES.map(c => ({ c, km: kmTo(lat, lon, c) })).sort((a, b) => a.km - b.km)[0], far = nf(km, 0);
  if (km > 60) { toast(L(`Вы далеко от городов на карте. Ближайший — ${cn(c)}, ${far} км.`, `You are far from the cities on the map. The nearest is ${cn(c)}, ${far} km.`, `Сіз картадағы қалалардан алыссыз. Ең жақыны — ${cn(c)}, ${far} км.`), 6000); return; }
  if (c.id !== S.city || !CITY) await switchCity(c.id);
  if (!CITY || CITY.id !== c.id || !E.ok) return;
  TOUR.last = performance.now();   // the city has just opened for this person: no idle tour over their place
  const m = E.C.meta, x = (lon - m.lon) * m.kx, z = -(lat - m.lat) * m.kz, i = E.grid.at(x, z), d = i < 250 ? CITY.ds[i] : null;
  ME.x = x; ME.z = z; ME.y = hT(x, z) + 2; ME.city = S.city;
  if (!ME.el) { ME.el = document.createElement('div'); ME.el.id = 'me'; ME.el.setAttribute('role', 'img'); }
  ME.el.setAttribute('aria-label', L('Вы здесь', 'You are here', 'Сіз мұндасыз'));
  $('#labels').appendChild(ME.el);
  if (d) selectD(i, false); else if (S.sel >= 0) unselect();
  const dist = acc > 1500 ? 9000 : 3600, p = 0.7, sh = viewShift(dist, p, 0);
  flyTo({ x: x + sh.x, z: z + sh.z, d: dist, p, a: 0 }, 1400);
  toast(d ? L(`Вы здесь: ${dn(d)}`, `You are here: ${dn(d)}`, `Сіз мұндасыз: ${dn(d)}`) : L('Вы здесь. Это место вне районов города.', 'You are here, outside the city’s districts.', 'Сіз мұндасыз. Бұл жер қала аудандарынан тыс.'));
}
// called with every frame's labels, which keep off the box it returns
function placeMe() {
  if (!ME.el) return null;
  if (ME.city !== S.city) { ME.el.remove(); return null; }
  if (!ME.el.isConnected) $('#labels').appendChild(ME.el);   // the labels were rebuilt (own zones)
  const v = new THREE.Vector3(ME.x, ME.y, ME.z).project(E.cam), on = v.z > -1 && v.z < 1;
  ME.el.hidden = !on;
  if (!on) return null;
  const x = (v.x * 0.5 + 0.5) * E.W, y = (-v.y * 0.5 + 0.5) * E.H;
  ME.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
  return [x - 12, y - 12, x + 12, y + 12];
}

// ---------------- how to move the map: for fingers or for a mouse and keys ----------------
function helpDialog() {
  const k = (...a) => a.map(t => `<kbd>${t}</kbd>`).join(' ');
  const rows = matchMedia('(pointer:coarse)').matches ? [
    [L('Один палец', 'One finger', 'Бір саусақ'), L('двигать карту', 'move the map', 'картаны жылжыту')],
    [L('Развести или свести пальцы', 'Spread or pinch', 'Саусақты ашу не қосу'), L('приблизить или отдалить', 'zoom in or out', 'жақындату не алыстату')],
    [L('Двойное касание', 'Double tap', 'Екі рет түрту'), L('приблизить; не отпуская, ведите вниз или вверх — зум одной рукой', 'zoom in; keep the finger down and slide to zoom with one hand', 'жақындату; саусақты алмай жүргізсеңіз — бір қолмен масштабтау')],
    [L('Касание двумя пальцами', 'Two-finger tap', 'Екі саусақпен түрту'), L('отдалить', 'zoom out', 'алыстату')],
    [L('Поворот двумя пальцами', 'Twist two fingers', 'Екі саусақпен бұру'), L('повернуть карту', 'turn the map', 'картаны бұру')],
    [L('Два пальца вверх или вниз', 'Two fingers up or down', 'Екі саусақ жоғары не төмен'), L('наклонить', 'tilt', 'еңкейту')],
    [L('Касание района', 'Tap a district', 'Ауданды түрту'), L('открыть его показатели', 'open its figures', 'көрсеткіштерін ашу')]
  ] : [
    [L('Колесо мыши', 'Mouse wheel', 'Тышқан дөңгелегі'), L('приблизить и отдалить', 'zoom in and out', 'жақындату және алыстату')],
    [L('Левая кнопка', 'Left button', 'Сол жақ түйме'), L('двигать карту; двойной щелчок — приблизить', 'move the map; double click to zoom in', 'картаны жылжыту; екі рет шерту — жақындату')],
    [L('Правая кнопка', 'Right button', 'Оң жақ түйме'), L('повернуть и наклонить', 'turn and tilt', 'бұру және еңкейту')],
    [k('+', '−'), L('масштаб', 'zoom', 'масштаб')], [k('←', '↑', '↓', '→'), L('двигать карту', 'move the map', 'картаны жылжыту')],
    [k('Q', 'E'), L('повернуть', 'turn', 'бұру')], [k('N', 'T'), L('на север; сверху или в перспективе', 'north up; top or perspective view', 'солтүстікке; жоғарыдан не перспективада')],
    [k('H'), L('весь город', 'the whole city', 'бүкіл қала')], [k('1') + '…' + k('5'), L('слои карты', 'map layers', 'карта қабаттары')], [k('/'), L('поиск', 'search', 'іздеу')], [k('?'), L('эта подсказка', 'this help', 'осы көмек')]
  ];
  dialog(L('Как управлять картой', 'How to move the map', 'Картаны басқару'), `<dl class="ways">${rows.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl>`);
}

// ---------------- keys and names of the map buttons ----------------
// keys go by their place on the keyboard (e.code), so they also work with a Russian or Kazakh layout
function navKey(e) {
  if (e.altKey || e.metaKey || e.ctrlKey || SH.on || !$('#dlg').hidden || !$('#welcome').hidden) return;
  if (e.target.closest && e.target.closest('input, textarea, select, [contenteditable], #chat')) return;
  const n = /^Digit([1-5])$/.exec(e.code || '');
  const run = e.code === 'Slash' || e.key === '/' || e.key === '?' ? (e.shiftKey || e.key === '?' ? helpDialog : () => act('search')) : n ? () => setLens(LENS[n[1] - 1].k) : e.code === 'KeyN' ? () => act('north') : e.code === 'KeyT' ? () => act('tilt') : null;
  if (!run) return;
  e.preventDefault();
  run();
}
const BTN_KEYS = { zin: '+', zout: '−', north: 'N', tilt: 'T', home: 'H' };
function initNav() {
  document.addEventListener('keydown', navKey);
  const btn = e => (e.pointerType === 'mouse' && e.target.closest ? e.target.closest('#mapbtns button') : null);
  document.addEventListener('pointerover', e => { const b = btn(e); if (b) tipBeside(b, esc(b.getAttribute('aria-label')) + (BTN_KEYS[b.dataset.act] ? `<kbd>${BTN_KEYS[b.dataset.act]}</kbd>` : '')); });
  document.addEventListener('pointerout', e => { if (btn(e)) tipHide(); });
  initBack();
  initKeyboard();
}

// ---------------- the on-screen keyboard ----------------
// It covers the lower part of the page, and the browser may slide the page up to show the field. The chat and the search
// keep to the part that is really visible: --vt and --vb are what the page has lost at the top and at the bottom.
function initKeyboard() {
  const v = window.visualViewport;
  if (!v) return;
  const fit = () => {
    const H = $('#stage').clientHeight, on = v.scale < 1.02 && H - v.height > 120, st = document.documentElement.style;
    st.setProperty('--vt', (on ? Math.max(0, v.offsetTop) : 0) + 'px');
    st.setProperty('--vb', (on ? Math.max(0, H - v.height - v.offsetTop) : 0) + 'px');
    if (on !== document.body.classList.contains('kb')) { document.body.classList.toggle('kb', on); if (on && S.chatOpen) scrollChat(); }
  };
  v.addEventListener('resize', fit);
  v.addEventListener('scroll', fit);
}

// ---------------- the phone's Back closes what is open, one thing at a time ----------------
// Android asks the page's CloseWatcher first (Chrome 126+, Samsung Internet 28+). One watcher stands while anything is
// open; with nothing open Back leaves the app, as people expect.
let WATCH = null;
function topOpen() {
  if (!$('#dlg').hidden) return closeDialog;
  if (!$('#langMenu').hidden) return () => toggleLangMenu(false);
  if (!$('#cityMenu').hidden) return () => toggleCityMenu(false);
  if (!$('#search').hidden) return closeSearch;
  if (SH.on) return stopShow;
  if (S.chatOpen) return () => toggleChat(false);
  if (isPhone() && S.sheet !== 'peek') return () => setSheet('peek');
  return S.sel >= 0 ? unselect : null;
}
function syncBack() {
  if (!topOpen()) { if (WATCH) { const w = WATCH; WATCH = null; w.destroy(); } return; }
  if (WATCH) return;
  WATCH = new CloseWatcher();
  WATCH.onclose = () => { WATCH = null; const shut = topOpen(); if (shut) shut(); syncBack(); };
}
function initBack() {
  if (!('CloseWatcher' in window) || !/Android/.test(navigator.userAgent)) return;
  const mo = new MutationObserver(syncBack);
  ['#dlg', '#langMenu', '#cityMenu', '#search', '#show', '#chat', '#panel'].forEach(q => mo.observe($(q), { attributes: true, attributeFilter: ['hidden', 'data-sheet'] }));
  window.addEventListener('hashchange', syncBack);   // a district opened or closed: the address names it
}
