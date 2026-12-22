// ============ boot: city loading, events, state ============
const PKEY = 'urbantwin2.prefs';
let CURC = null, LOADSEQ = 0;
function saveState() {
  try { localStorage.setItem(PKEY, JSON.stringify({ lang: S.lang, role: S.role, city: S.city, lens: S.lens, w: S.w, narr: SH.narr, morning: !!S.morning })); } catch (e) { /* storage unavailable */ }
}
function loadState() {
  try {
    const p = JSON.parse(localStorage.getItem(PKEY) || 'null');
    if (!(p && LANGS.some(l => l.k === p.lang))) S.lang = browserLang(navigator.languages || [navigator.language]) || S.lang;
    if (p) {
      if (LANGS.some(l => l.k === p.lang)) S.lang = p.lang;
      if (p.role) S.role = p.role;
      if (CITIES.some(c => c.id === p.city)) S.city = p.city;
      if (LENS.some(l => l.k === p.lens)) S.lens = p.lens;
      if (p.w && MK.every(k => typeof p.w[k] === 'number')) S.w = p.w;
      SH.narr = p.narr === true;
      S.morning = p.morning === true;
    }
  } catch (e) { /* ignore */ }
}

function progress(txt, f) {
  LASTP = [txt, f];
  const intro = introState() === 'on';
  if (intro) { const t = $('#itxt'); if (t) { t.textContent = txt; $('#intro').style.setProperty('--p', clamp(f, 0, 1).toFixed(3)); } }
  if (!$('#welcome').hidden) { const w = $('#wload'); if (w) { w.textContent = txt; w.style.setProperty('--p', clamp(f, 0, 1).toFixed(3)); } }
  else if (!intro) setLoading(txt, f);
}
async function switchCity(id, first = false) {
  const seq = ++LOADSEQ, cfg = cityById(id);
  S.city = id; S.sel = -1; S.cmp = -1; LOADERR = false;
  toggleCityMenu(false);
  tipHide();
  // the card and the legend wait for the new city instead of showing the old one under its name
  renderTop(); renderLens(); renderPanel();
  saveState();
  const msg = L(`Загружаю карту: ${cn(cfg)}`, `Loading the map: ${cn(cfg)}`, `Карта жүктелуде: ${cn(cfg)}`);
  progress(msg, 0.02);
  if (E.ok && E.city && !first) await sinkOut();
  let C;
  try {
    C = await fetchCity(id, (got, tot) => { if (seq === LOADSEQ) progress(`${msg}, ${nf(got / 1048576, 1)} ${L('МБ', 'MB', 'МБ')}`, tot ? 0.04 + (0.46 * got) / tot : Math.min(0.48, 0.04 + got / 14e6)); });
  } catch (e) {
    if (seq !== LOADSEQ) return;
    LOADERR = true;
    const w = $('#wload'); if (w) { w.textContent = loadErrText(); w.style.setProperty('--p', '0'); }
    hideLoading(); renderPanel();
    if (isPhone()) setSheet('half');
    introEnd(true);
    return;
  }
  if (seq !== LOADSEQ) return;
  CURC = C;
  await rebuildCity(false, seq, first);
}
function zoneFromUpload(z, i) {
  const polys = [];
  z.rings.forEach(r => { const f = Float32Array.from(r.pts.flat()); if (!r.hole || !polys.length) polys.push([f]); else polys[polys.length - 1].push(f); });
  const outer = polys.map(p => p[0]).sort((a, b) => Math.abs(ringArea(b)) - Math.abs(ringArea(a)))[0];
  let cx = 0, cz = 0, n = outer.length / 2;
  for (let k = 0; k < n; k++) { cx += outer[2 * k]; cz += outer[2 * k + 1]; }
  return { id: i, ru: z.name, en: z.name, label: z.name, kk: '', cen: [cx / n, cz / n], polys, rings: polys.flat(), vals: z.vals };
}
async function rebuildCity(zonesOnly, seq, first) {
  E.ready = null;
  const C = CURC, cu = CUSTOM[S.city];
  let raw = C.dists, zonesMode = C.meta.dmode === 'zones';
  if (cu && cu.zones) {
    raw = cu.zones.map(zoneFromUpload);
    const ms = zoneMetrics(C, raw);
    raw.forEach((z, i) => { z.m = ms[i]; });
    zonesMode = true;
  }
  const ds = deriveDistricts(raw, cu && cu.rows ? cu : null, C);
  if (cu && cu.zones) ds.forEach((d, i) => { const v = raw[i].vals || {}; MK.forEach(k => { if (v[k] != null) { d[k] = v[k]; d.src[k] = 'csv'; } }); });
  const stale = () => seq != null && seq !== LOADSEQ;
  await yieldTask();
  if (stale()) return;
  CITY = { id: S.city, C, ds, zones: zonesMode, custom: !!(cu && cu.zones), lstMean: ds.lstMean };
  satStats(C);
  CITY.bounds = boundsOf(ds);
  refreshIndex();
  await yieldTask();
  if (stale()) return;
  renderAll();
  const msg = L(`Строю 3D-модель: ${cn(cityById(S.city))}`, `Building the 3D model: ${cn(cityById(S.city))}`, `3D-модель құрылуда: ${cn(cityById(S.city))}`);
  await yieldTask();
  if (stale()) return;
  if (E.ok) {
    await buildScene(C, ds, f => { if (seq == null || seq === LOADSEQ) progress(msg, 0.5 + 0.5 * f); });
    if (seq != null && seq !== LOADSEQ) return;
    apply3D();
    homeView(first ? 1 : 1100);
    tourReady();
    appPrefs();
    // buildings rise once the intro steps aside
    if (introState() === 'on') INTRORISE = first ? 2600 : 1800; else riseIn(first ? 2600 : 1800);
  } else draw2D();
  hideLoading();
  const w = $('#wload'); if (w) { w.textContent = L('Карта готова', 'The map is ready', 'Карта дайын'); w.style.setProperty('--p', '1'); }
  updOff();
  E.ready = S.city;
  syncHash();
  introTry();
}

// city-wide summer surface temperature statistics inside the city (for the heat colour scale)
function satStats(C) {
  if (!C.sat) return;
  const G = makeGrid(C.bbox, 60, 900);
  C.region.forEach(p => fillRings(G, p, 1));
  const v = [];
  for (let r = 0; r < G.H; r += 2) for (let c = 0; c < G.W; c += 2) {
    if (G.g[r * G.W + c] !== 1) continue;
    const s = satAt(C.sat, G.x0 + (c + 0.5) * G.cs, G.z0 + (r + 0.5) * G.cs);
    if (s) v.push(s.lst);
  }
  if (v.length < 50) return;
  v.sort((a, b) => a - b);
  const m = CITY.lstMean != null ? CITY.lstMean : mean(v), p5 = v[Math.floor(v.length * 0.04)], p95 = v[Math.floor(v.length * 0.96)];
  CITY.lstMean = m;
  CITY.lstSpan = Math.max(3, m - p5, p95 - m);
  CITY.lstHot = p95; CITY.lstCool = p5;
}

// ---------------- 2D fallback when WebGL is unavailable ----------------
function draw2D() {
  const host = $('#stage');
  let cv = host.querySelector('canvas.flat');
  if (!cv) { cv = document.createElement('canvas'); cv.className = 'flat'; host.appendChild(cv); cv.addEventListener('click', e => { const i = flatPick(e); onMapClick(i); }); }
  const C = CURC, dpr = Math.min(2, devicePixelRatio || 1), W = host.clientWidth, H = host.clientHeight;
  cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px';
  const g = cv.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.fillStyle = COL.base; g.fillRect(0, 0, W, H);
  if (!C || !CITY) return;
  updOff();
  const off = panelOffset(), [x0, z0, x1, z1] = C.region.length ? ringsBBox(C.region.map(p => p[0])) : C.bbox;
  const aw = W - off.l - off.r - 24, ah = H - off.t - off.b - 24, k = Math.min(aw / (x1 - x0), ah / (z1 - z0));
  const ox = off.l + 12 + (aw - (x1 - x0) * k) / 2 - x0 * k, oz = off.t + 12 + (ah - (z1 - z0) * k) / 2 - z0 * k;
  E.flat = { k, ox, oz };
  const path = rings => { g.beginPath(); rings.forEach(r => { for (let i = 0; i < r.length; i += 2) { const X = ox + r[i] * k, Y = oz + r[i + 1] * k; i ? g.lineTo(X, Y) : g.moveTo(X, Y); } g.closePath(); }); };
  C.region.forEach(p => { path(p); g.fillStyle = COL.plate; g.fill('evenodd'); });
  CITY.ds.forEach(d => { d.polys.forEach(p => { path(p); g.fillStyle = lensHex(S.lens, d); g.globalAlpha = S.sel < 0 || S.sel === d.i ? 0.62 : 0.22; g.fill('evenodd'); g.globalAlpha = 1; }); });
  [['grass', COL.grass], ['park', COL.park], ['wood', COL.wood]].forEach(([n, c]) => C.green[n].forEach(p => { path(p); g.fillStyle = c; g.fill('evenodd'); }));
  C.water.forEach(p => { path(p); g.fillStyle = COL.water; g.fill('evenodd'); });
  g.strokeStyle = '#fff'; g.lineCap = 'round';
  C.roads.slice().sort((a, b) => b.c - a.c).forEach(r => { g.lineWidth = Math.max(0.5, [22, 17, 13, 10, 7, 4, 5][r.c] * k); g.beginPath(); for (let i = 0; i < r.p.length; i += 2) { const X = ox + r.p[i] * k, Y = oz + r.p[i + 1] * k; i ? g.lineTo(X, Y) : g.moveTo(X, Y); } g.stroke(); });
  g.fillStyle = '#C9CDC8';
  const u = C.meta.u, T = C.meta.tile;
  C.tiles.forEach(t => { const a = t.a, bx = t.tx * T, bz = t.tz * T; for (let i = 0; i < a.length;) { i += 2; const kk = a[i++]; g.beginPath(); for (let r = 0; r < kk; r++) { const m = a[i++]; let x = a[i++], z = a[i++]; g.moveTo(ox + (bx + x * u) * k, oz + (bz + z * u) * k); for (let v = 1; v < m; v++) { x += a[i++]; z += a[i++]; g.lineTo(ox + (bx + x * u) * k, oz + (bz + z * u) * k); } g.closePath(); } g.fill('evenodd'); } });
  CITY.ds.forEach(d => { path(d.rings); g.strokeStyle = S.sel === d.i ? COL.sel : COL.border; g.lineWidth = S.sel === d.i ? 3 : 1; g.stroke(); });
  g.font = "500 15px 'Fira Sans Condensed', 'Roboto Condensed', sans-serif"; g.textAlign = 'center';
  CITY.ds.forEach(d => { const X = ox + d.cen[0] * k, Y = oz + d.cen[1] * k; g.lineWidth = 4; g.strokeStyle = 'rgba(255,255,255,.9)'; g.strokeText(dl(d), X, Y); g.fillStyle = INK; g.fillText(dl(d), X, Y); });
}
function flatPick(e) {
  if (!E.flat || !CITY) return -1;
  const r = e.target.getBoundingClientRect(), x = (e.clientX - r.left - E.flat.ox) / E.flat.k, z = (e.clientY - r.top - E.flat.oz) / E.flat.k;
  for (const d of CITY.ds) if (pointInRings(x, z, d.rings)) return d.i;
  return -1;
}
// stand-ins so UI code can call engine functions without WebGL
if (typeof window !== 'undefined') {
  const _apply = apply3D;
  apply3D = function () { if (E.ok) _apply(); else if (CURC) draw2D(); };
}

// ---------------- events ----------------
function act(a, el, ev) {
  const [k, v] = a.split(':');
  if (k !== 'langmenu' && k !== 'lang') toggleLangMenu(false);
  switch (k) {
    case 'city': if (v !== S.city) { switchCity(v); if (!$('#welcome').hidden) showWelcome(); } else toggleCityMenu(false); break;
    case 'retry': switchCity(S.city, !E.city); break;
    case 'citymenu': toggleCityMenu(); break;
    case 'lens': setLens(v); break;
    // the city tab pressed again on a district goes back to the whole city, as a phone's tab bar does
    case 'tab': if (v === 'city' && S.tab === 'city' && S.sel >= 0 && !(isPhone() && S.sheet === 'peek')) unselect(); else { S.tab = v; renderPanel(); } $('#pbody').scrollTop = 0; if (isPhone() && S.sheet === 'peek') setSheet('half'); saveState(); break;
    case 'near': nearD(+v); break;
    case 'today': showToday(); break;
    case 'pick': selectD(+v); break;
    case 'rsort': rankSort(v); break;
    case 'airnow': airNow(); break;
    case 'share': toggleCityMenu(false); shareLink(); break;
    case 'unsel': unselect(); $('#pbody').scrollTop = 0; break;
    case 'role': chooseRole(v); break;
    case 'chat': toggleChat(); break;
    case 'ask': askAI(el.dataset.q); break;
    case 'aimode': S.aiMode = v === 'claude' && SAMPLE ? 'claude' : 'local'; renderChatPanel(); break;
    case 'langmenu': toggleLangMenu(); break;
    case 'install': toggleCityMenu(false); installApp(); break;
    case 'morning': morningDialog(); break;
    case 'notifyon': closeDialog(); notifyOn(); break;
    case 'copyfeed': copyFeed(el.dataset.u); break;
    case 'dlgclose': closeDialog(); break;
    case 'lang': toggleLangMenu(false); setLang(v); if ($('#welcome').hidden) $('#bLang').focus(); break;
    case 'zin': if (E.ok) zoomBy(0.6); break;
    case 'zout': if (E.ok) zoomBy(1.6); break;
    case 'tilt': if (E.ok) tiltToggle(); break;
    case 'north': if (E.ok) flyTo({ ...camState(), a: 0 }, 600); break;
    case 'panel':
      CHATFOLD = false;
      document.body.classList.toggle('panel-min');
      if (S.chatOpen && innerWidth < 1200 && !document.body.classList.contains('panel-min')) toggleChat(false);
      renderTop(); updOff(); if (E.ok) requestRender(); else if (CURC) draw2D(); break;
    case 'search': if (typeof openSearch === 'function') openSearch(); break;
    case 'searchclose': closeSearch(); break;
    case 'spick': pickResult(SR.res[+v]); break;
    case 'spickd': closeSearch(); selectD(+v); break;
    case 'show': if (typeof startShow === 'function') startShow(); break;
    case 'shownext': showNext(); break;
    case 'showprev': showPrev(); break;
    case 'showpause': showPause(); break;
    case 'showstop': stopShow(); break;
    case 'shownarr': showNarr(); break;
    case 'home': if (E.ok) { S.sel >= 0 ? flyDistrict(S.sel) : homeView(); } break;
    case 'orbit': if (E.ok) { const on = orbit(!E.ctl.autoRotate); el.setAttribute('aria-pressed', String(on)); if (on) toast(L('Облёт города. Коснитесь карты, чтобы остановить.', 'Flying around the city. Touch the map to stop.', 'Қаланы айналып ұшу. Тоқтату үшін картаны түртіңіз.'), 2600); } break;
    case 'lensd': { const [, k2, i2] = a.split(':'); setLens(k2); selectD(+i2); break; }
    case 'sheet': setSheet(S.sheet === 'peek' ? 'half' : S.sheet === 'half' ? 'full' : 'peek'); break;
    case 'tpl': saveFile(`UrbanTwin_${S.city}_template.csv`, '\uFEFF' + csvTemplate(), 'text/csv'); break;
    case 'report': saveFile(`UrbanTwin_${S.city}_report.html`, reportHTML(), 'text/html'); break;
    case 'copy': copyText(tableText()); break;
    case 'shot': { const u = snapshotPNG(); if (u) saveFile(`UrbanTwin_${S.city}.png`, dataURLBlob(u), 'image/png'); break; }
    case 'clearcsv': delete CUSTOM[S.city]; rebuildCity(true); break;
    case 'wreset': S.w = { ...W0 }; refreshIndex(); saveState(); renderPanel(); renderLens(); apply3D(); break;
    default: break;
  }
}
// the masthead's weather line opens the full weather block of the city card
function showToday() {
  S.tab = 'city';
  if (S.sel >= 0) unselect(); else renderPanel();
  if (isPhone()) setSheet('full');
  const t = $('#today'), b = $('#pbody');
  if (t) b.scrollTo({ top: b.scrollTop + t.getBoundingClientRect().top - b.getBoundingClientRect().top - 12, behavior: reduceMotion() ? 'auto' : 'smooth' });
}
function dataURLBlob(u) { const [h, b] = u.split(','), bin = atob(b), a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return new Blob([a], { type: (h.match(/data:([^;]+)/) || [])[1] || 'application/octet-stream' }); }
function chooseRole(k) {
  hideWelcome();
  if (k !== 'skip') {
    const r = ROLES.find(x => x.k === k);
    S.role = k;
    if (r) { S.lens = r.lens; S.tab = r.tab; }
  } else S.role = S.role || 'skip';
  saveState(); syncHash();
  renderLens(); renderPanel(); apply3D(); updOff();
  // on a phone the answer to the chosen question lies in the sheet: open it half-way
  if (isPhone()) setSheet(k === 'skip' ? 'peek' : 'half');
  if (!$('#loading').hidden && CITY && E.city) hideLoading();
  else if (!CITY && !LOADERR) setLoading($('#wload') ? $('#wload').textContent : L('Загружаю карту…', 'Loading the map…', 'Карта жүктелуде…'), 0.3);
}
function bindEvents() {
  document.addEventListener('click', e => {
    const el = e.target.closest('[data-act]');
    if (el) { act(el.dataset.act, el, e); return; }
    if (!e.target.closest('#cityMenu') && !e.target.closest('#cityBtn')) toggleCityMenu(false);
    if (!e.target.closest('#langMenu') && !e.target.closest('#bLang')) toggleLangMenu(false);
    if (e.target.id === 'dlg') closeDialog();
  });
  document.addEventListener('input', e => {
    const t = e.target;
    if (t.dataset && t.dataset.w) {
      S.w[t.dataset.w] = +t.value / 100;
      refreshIndex(); updWeights(); apply3D(); renderLens();
    }
  });
  document.addEventListener('change', e => {
    const t = e.target;
    if (t.dataset && t.dataset.w) saveState();
    else if (t.id === 'corX' || t.id === 'corY') { S.cor[t.id === 'corX' ? 'x' : 'y'] = t.value; renderPanel(); }
    else if (t.id === 'cmpSel') { S.cmp = +t.value; renderPanel(); }
    else if (t.id === 'file') { handleFile(t.files && t.files[0]); t.value = ''; }
  });
  window.addEventListener('hashchange', onHashChange);
  document.addEventListener('submit', e => { if (e.target.id === 'askF') { e.preventDefault(); const q = $('#q'); askAI(q.value); q.value = ''; } });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      if (closeDialog()) { /* the dialog first */ }
      else if (!$('#langMenu').hidden) { toggleLangMenu(false); $('#bLang').focus(); }
      else if (!$('#cityMenu').hidden) toggleCityMenu(false);
      else if (S.chatOpen) toggleChat(false);
      else if (S.sel >= 0) unselect();
    } else if (e.key === 'Enter' && e.target.matches && e.target.matches('tr[data-act]')) act(e.target.dataset.act, e.target, e);
    else if (/^(Arrow(Left|Right|Up|Down)|Home|End)$/.test(e.key) && e.target.closest && e.target.closest('[role=tablist]')) {
      // arrows walk along the sections and the layers; the map does not move meanwhile
      const b = [...e.target.closest('[role=tablist]').querySelectorAll('[role=tab]')], i = b.indexOf(e.target);
      const n = e.key === 'Home' ? 0 : e.key === 'End' ? b.length - 1 : (i + (/Right|Down/.test(e.key) ? 1 : b.length - 1)) % b.length;
      e.preventDefault(); e.stopPropagation();
      act(b[n].dataset.act, b[n], e); b[n].focus();
    }
    else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && e.target.closest && e.target.closest('#langMenu')) {
      e.preventDefault();
      const b = [...$('#langMenu').querySelectorAll('button')], i = b.indexOf(e.target);
      b[(i + (e.key === 'ArrowDown' ? 1 : b.length - 1)) % b.length].focus();
    }
  });
  // a district hovered with the mouse, or focused from the keyboard, anywhere in the card shows its outline on the map
  const pickIn = t => { const el = t && t.closest ? t.closest('#pbody [data-act^="pick:"]') : null; return el ? +el.dataset.act.slice(5) : -1; };
  document.addEventListener('pointerover', e => { if (e.pointerType === 'mouse') panelHover(pickIn(e.target)); });
  document.addEventListener('focusin', e => { if (e.target.matches && e.target.matches(':focus-visible')) panelHover(pickIn(e.target)); });
  document.addEventListener('focusout', e => { const i = pickIn(e.target); if (i >= 0 && i === PHOV && pickIn(e.relatedTarget) < 0) panelHover(-1); });
  // scatter dots: tooltip with both values
  const scatHit = e => (e.target.closest ? e.target.closest('.scat .hit') : null);
  document.addEventListener('pointerover', e => { const t = scatHit(e); if (!t || !CITY) return; const d = CITY.ds[+t.dataset.i]; if (d) tipShow(`<b>${esc(dl(d))}</b>${esc(fmv(S.cor.x, d[S.cor.x]))} · ${esc(fmv(S.cor.y, d[S.cor.y]))}`, e.clientX, e.clientY); });
  document.addEventListener('pointermove', e => { if (scatHit(e)) moveTip(e.clientX, e.clientY); });
  document.addEventListener('pointerout', e => { if (scatHit(e)) tipHide(); });
  // drag & drop a file anywhere
  document.addEventListener('dragover', e => { e.preventDefault(); const d = $('#drop'); if (d) d.classList.add('over'); });
  document.addEventListener('dragleave', e => { if (!e.relatedTarget) { const d = $('#drop'); if (d) d.classList.remove('over'); } });
  document.addEventListener('drop', e => { e.preventDefault(); const d = $('#drop'); if (d) d.classList.remove('over'); const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]; if (f && CURC) { S.tab = 'data'; handleFile(f); } });
  // bottom sheet drag (phones)
  const p = $('#panel');
  // the card changes width for the ranking: keep the map margins in step once it settles
  p.addEventListener('transitionend', e => { if (e.target === p && e.propertyName === 'width') { updOff(); if (E.ok) requestRender(); } });
  // The finger moves the sheet 1:1 from its header, from the layer dock above it, and from its content while the content
  // cannot scroll that way: always in the peek and half states, and in a full sheet when pulled down from the top.
  // On release it settles where the finger was heading: a quick flick moves one step, a slow drag goes to the nearest state.
  const pb = $('#pbody'), dock = $('#lens');
  let sd = null, sdEndAt = 0;
  const sdFrom = t => (t.closest('.grip, .phead, #lens') ? 'head' : t.closest('#pbody') ? 'body' : null);
  // times come from the input events themselves, so a slow frame does not turn a flick into a slow drag
  const sdStart = (t, y, ts) => {
    sd = null;
    if (!isPhone() || SH.on) return;
    const src = sdFrom(t);
    if (src) sd = { y0: y, ys: y, t0: ts, h0: sheetPx(), h: sheetPx(), src, moved: false, hist: [[ts, y]] };
  };
  // true while this move belongs to the sheet (the caller then keeps the page from scrolling)
  const sdMove = (y, ts) => {
    if (!sd) return false;
    const dy = y - sd.y0;
    if (!sd.moved) {
      // a full sheet's content scrolls; it moves the sheet only when pulled down from its very top
      if (sd.src === 'body' && S.sheet === 'full' && dy !== 0) { if (!(dy > 0 && pb.scrollTop <= 0)) { sd = null; return false; } }
      if (Math.abs(dy) < 6) return sd.src === 'body' && S.sheet === 'full';
      // the sheet trails the finger by the 6 px slop only, however the browser batched the first moves
      sd.moved = true; sd.y0 += Math.sign(dy) * 6;
      document.body.classList.add('sheet-drag');
    }
    const lo = sheetPxOf('peek'), hi = sheetPxOf('full');
    let h = sd.h0 - (y - sd.y0);
    if (h > hi) h = hi + (h - hi) * 0.25; else if (h < lo) h = lo - (lo - h) * 0.25;
    sd.h = h;
    dragSheet(h);
    sd.hist.push([ts, y]);
    while (sd.hist.length > 2 && ts - sd.hist[0][0] > 100) sd.hist.shift();
    return true;
  };
  const sdEnd = ts => {
    const d = sd;
    sd = null;
    if (!d || !d.moved) return false;
    document.body.classList.remove('sheet-drag');
    sdEndAt = performance.now();
    // a flick: fast at the end, or a short quick stroke as a whole; it moves one step in its direction
    const [t0, y0] = d.hist[0], [t1, y1] = d.hist[d.hist.length - 1], last = d.hist[d.hist.length - 1][1];
    const v = (y1 - y0) / Math.max(8, t1 - t0), quick = ts - d.t0 < 300 && Math.abs(last - d.ys) > 30;
    const up = v < -0.35 || (quick && last < d.ys), down = v > 0.35 || (quick && last > d.ys);
    const order = ['peek', 'half', 'full'], hs = order.map(sheetPxOf), h = d.h;
    let k = hs.reduce((b, x, i) => (Math.abs(x - h) < Math.abs(hs[b] - h) ? i : b), 0);
    if (up) { k = hs.findIndex(x => x > h + 1); if (k < 0) k = 2; }
    else if (down) { k = 0; for (let i = 2; i >= 0; i--) if (hs[i] < h - 1) { k = i; break; } }
    setSheet(order[k]);
    return true;
  };
  for (const el of [p, dock]) {
    el.addEventListener('touchstart', e => { if (e.touches.length === 1) sdStart(e.target, e.touches[0].clientY, e.timeStamp); else sd = null; }, { passive: true });
    el.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && e.button === 0) sdStart(e.target, e.clientY, e.timeStamp); });
  }
  document.addEventListener('touchmove', e => { if (sd && e.touches.length === 1 && sdMove(e.touches[0].clientY, e.timeStamp) && e.cancelable) e.preventDefault(); }, { passive: false });
  document.addEventListener('touchend', e => sdEnd(e.timeStamp));
  document.addEventListener('touchcancel', e => sdEnd(e.timeStamp));
  window.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') sdMove(e.clientY, e.timeStamp); });
  window.addEventListener('pointerup', e => { if (e.pointerType === 'mouse') sdEnd(e.timeStamp); });
  // a drag that ends on a tab or a button is not a press of it
  window.addEventListener('click', e => { if (performance.now() - sdEndAt < 60) { e.stopPropagation(); e.preventDefault(); } }, true);
  let wasPhone = isPhone();
  let wasShort = !isPhone() && innerHeight < 500;
  window.addEventListener('resize', () => {
    const ph = isPhone(), short = !ph && innerHeight < 500;
    if (short !== wasShort) { wasShort = short; document.body.classList.toggle('panel-min', short); }
    if (ph !== wasPhone) { wasPhone = ph; setSheet(S.sheet); renderAll(); }
    updOff();
    if (!E.ok && CURC) draw2D();
  });
}

async function initCaps() {
  if (!inClaude()) return;
  try { DL = await window.claude.use('downloads'); } catch (e) { DL = null; }
  try { UI = await window.claude.use('ui'); } catch (e) { UI = null; }
  try { TTS = await window.claude.use('tts'); } catch (e) { TTS = null; }
  if (TTS && typeof TTS.onState === 'function') { try { TTS.onState(onTtsState); } catch (e) { /* icon stays still */ } }
  if (TTS && SH.on) renderShow();
  if (UI && typeof UI.share === 'function') { try { UISH = await UI.share({ at: $('#bShare'), change(st) { UIST = st; } }); } catch (e) { UISH = null; } }
  try { SAMPLE = await window.claude.use('sample'); } catch (e) { SAMPLE = null; }
  if (SAMPLE && S.chatOpen) renderChatPanel();
  try { AIRWS = !!(SAMPLE && typeof SAMPLE.limits === 'function' && (await SAMPLE.limits()).webSearch); } catch (e) { AIRWS = false; }
  if (AIRWS && CITY && S.tab === 'city' && S.sel < 0) renderPanel();
}

async function boot(hot) {
  // a hot reload keeps the page as it was: no intro
  if (hot) introKill();
  loadState();
  if (hot && typeof hot === 'object') {
    ['lang', 'role', 'lens', 'tab', 'sheet'].forEach(k => { if (hot[k] != null) S[k] = hot[k]; });
    if (hot.city && CITIES.some(c => c.id === hot.city)) S.city = hot.city;
    if (hot.w) S.w = hot.w;
    if (hot.cor) S.cor = hot.cor;
  }
  // a shared link (#city-district-layer) opens that view; a hot reload keeps its own state
  const H = hot ? null : parseHash(location.hash);
  if (H) { S.city = H.city; S.lens = H.lens; }
  if (isPhone() && !hot) S.sheet = 'peek';
  // short landscape screens keep the side panel folded so the map has room
  if (!isPhone() && innerHeight < 500) document.body.classList.add('panel-min');
  renderTop(); renderLens(); renderPanel();
  // without 3D the map is a drawing: the buttons that move the camera would do nothing
  if (!initEngine($('#stage'))) document.body.classList.add('flat');
  setSheet(S.sheet);
  bindEvents();
  initTour();
  initApp();
  initCaps();
  // weather and air from Open-Meteo: on the website only, Claude does not let the page reach other sites
  if (!inClaude()) loadLive(() => { renderNow(); if (CITY && S.tab === 'city' && S.sel < 0) renderPanel(); });
  // sizes measured before the page's own font arrived are taken again
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { renderTabs(); fitLens(); fillLabels(); updOff(); if (S.tab === 'ana') drawScatter(); });
  if (window.claude && window.claude.hot) window.claude.hot.snapshot(() => ({ lang: S.lang, role: S.role, city: S.city, lens: S.lens, tab: S.tab, sheet: S.sheet, sel: S.sel, w: S.w, cor: S.cor }));
  const firstVisit = !S.role && !(hot && hot.role) && !H;
  if (firstVisit) { showWelcome(); introTry(); }
  // never hold the page behind the intro for long: the loading card shows the rest
  if (introState() === 'on') setTimeout(() => introEnd(true), 12000);
  await switchCity(S.city, true);
  if (hot && hot.sel >= 0 && CITY && CITY.ds[hot.sel]) selectD(hot.sel, true);
  else if (H && H.slug && CITY) { const i = slugs().indexOf(H.slug); if (i >= 0) selectD(i, true); }
  syncHash();
  window.setCam = setCam; window.fitShadow = fitShadow; window.UT = { S, E, step: (ms, n) => stepFrames(ms, n), get CITY() { return CITY; }, selectD, setLens, switchCity, askAI, aiLocal, toggleChat, chooseRole, homeView, flyDistrict, renderAll, setSheet, handleFile, zoneMetrics, get C() { return CURC; }, ...testHooks(),
    rankOrder: () => rankRows().map(d => d.i), hash: () => hashOf() };
  Object.defineProperty(window.UT, 'lastPick', { get: () => SR.last });
}

// ---------------- test hooks (used by test/e2e) ----------------
function testHooks() {
  return {
    ready: () => E.ready === S.city && (!E.ok || E.built),
    search: q => query(searchIndex(), q),
    startShow: () => startShow(),
    introState: () => introState(),
    showState: () => ({ on: SH.on, n: SH.n, paused: SH.paused, narr: SH.narr, speaking: SH.speaking, tok: SH.tok }),
    camInBox(bb, m) { const t = E.ctl.target; return t.x >= bb[0] - m && t.x <= bb[2] + m && t.z >= bb[1] - m && t.z <= bb[3] + m; },
    camState: () => camState(),
    // the idle tour's timings (ms) and turning speed, so tests need not wait minutes
    tourCfg: o => Object.assign(TOUR.cfg, o),
    hT: (x, z) => hT(x, z),
    maxFlatLevel: () => E.lodStat.maxLv,
    // move the view by screen pixels, as a drag would
    panBy(dx, dy) { E.ctl.panBy(dx, dy); requestRender(); },
    // GeoJSON with two 3×3 km zones side by side around the centre of the built-up core
    testZonesFile() {
      const c = coreCenter(), m = E.C.meta, ll = (x, z) => [m.lon + x / m.kx, m.lat - z / m.kz];
      const sq = (x0, z0, x1, z1) => [[ll(x0, z0), ll(x1, z0), ll(x1, z1), ll(x0, z1), ll(x0, z0)]];
      const f = (name, x0, x1) => ({ type: 'Feature', properties: { name }, geometry: { type: 'Polygon', coordinates: sq(x0, c[1] - 1500, x1, c[1] + 1500) } });
      return new File([JSON.stringify({ type: 'FeatureCollection', features: [f('Запад', c[0] - 3000, c[0]), f('Восток', c[0], c[0] + 3000)] })], 'zones.geojson', { type: 'application/geo+json' });
    },
    view(name) {
      if (!E.ok) return;
      if (name === 'home' || name === 'start') homeView(1);
      else if (name === 'mountain') {
        // highest terrain point inside the city boundary
        const C = E.C, rings = C.region.map(p => p[0]), [x0, z0, x1, z1] = ringsBBox(rings);
        let best = [(x0 + x1) / 2, (z0 + z1) / 2], bh = -Infinity;
        for (let i = 0; i <= 60; i++) for (let j = 0; j <= 60; j++) {
          const x = x0 + ((x1 - x0) * i) / 60, z = z0 + ((z1 - z0) * j) / 60;
          if (!C.region.some(pg => pointInRings(x, z, pg))) continue;
          const h = hT(x, z);
          if (h > bh) { bh = h; best = [x, z]; }
        }
        setCam({ x: best[0], z: best[1], d: 3000, p: 0.9, a: camState().a }); requestRender();
      }
      else { const c = coreCenter(); setCam({ x: c[0], z: c[1], d: name === 'mid' ? 3000 : 400, p: name === 'mid' ? 0.9 : 1.0, a: camState().a }); requestRender(); }
    },
    drawNow() { draw(clock()); const i = E.R.info.render; return { calls: i.calls, tris: i.triangles }; },
    groundAt: (x, z) => (E.ground ? groundSample(E.ground, x, z) : null),
    // a point deep inside the largest park (best of a 19×19 grid by distance to the park's edges)
    bigParkCentroid() {
      const P = (E.C.green.park || []).slice().sort((a, b) => Math.abs(ringArea(b[0])) - Math.abs(ringArea(a[0])))[0];
      if (!P) return null;
      const [x0, z0, x1, z1] = ringsBBox([P[0]]), seg = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1); return Math.hypot(x - ax - t * dx, z - az - t * dz); };
      let best = null, bd = -1;
      for (let i = 1; i < 20; i++) for (let j = 1; j < 20; j++) {
        const x = x0 + ((x1 - x0) * i) / 20, z = z0 + ((z1 - z0) * j) / 20;
        if (!pointInRings(x, z, P)) continue;
        let m = Infinity;
        for (const r of P) { const n = r.length / 2; for (let k = 0; k < n; k++) { const q = (k + 1) % n; m = Math.min(m, seg(x, z, r[2 * k], r[2 * k + 1], r[2 * q], r[2 * q + 1])); } }
        if (m > bd) { bd = m; best = [x, z]; }
      }
      return best;
    },
    // middle of the longest straight piece of a main road
    majorRoadMid() {
      let best = null, bl = 0;
      for (const r of E.C.roads) { if (r.c > 1) continue; const p = r.p; for (let i = 0; i + 3 < p.length; i += 2) { const l = Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]); if (l > bl) { bl = l; best = [(p[i] + p[i + 2]) / 2, (p[i + 1] + p[i + 3]) / 2]; } } }
      return best;
    },
    timeFrames(n) {
      const gl = E.R.getContext(), px = new Uint8Array(4), sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      draw(clock()); sync();
      const t = performance.now();
      for (let k = 0; k < n; k++) { draw(clock()); sync(); }
      return (performance.now() - t) / n;
    }
  };
}
if (window.__UT_MANUAL) window.__UT_BOOT = boot;
else if (window.claude && window.claude.hot && window.claude.hot.ready) window.claude.hot.ready(boot);
else boot(window.claude && window.claude.hot ? window.claude.hot.data : null);
