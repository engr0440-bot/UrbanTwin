// ============ presentation mode: a guided flight over the city for a talk or a defence ============
// intro → districts from the most to the least comfortable → final ranking; 8 s per step unless paused
function showSteps(ds) {
  return [{ t: 'intro' }, ...ds.slice().sort((a, b) => b.idx - a.idx).map(d => ({ t: 'd', i: d.i })), { t: 'final' }];
}

const SH = { on: false, n: 0, paused: false, steps: [], adv: null, orb: null, left: 8000, t0: 0, prev: null };
// timers run on the engine clock with 3D (the tests step it) and on plain timeouts on the 2D map,
// where nothing ticks the engine's animations
const showNow = () => (E.ok ? clock() : performance.now());
function showTimer(ms, done) {
  if (E.ok) return anim(ms, () => {}, done);
  return { h: setTimeout(done, ms) };
}
function showCancel() {
  [SH.adv, SH.orb].forEach(a => { if (a && a.h) clearTimeout(a.h); });
  E.anims = E.anims.filter(a => a !== SH.adv && a !== SH.orb);
  SH.adv = SH.orb = null;
}
// auto-advance after `ms`
function showArm(ms) {
  SH.t0 = showNow(); SH.left = ms;
  SH.adv = showTimer(ms, () => { SH.adv = null; if (SH.on && !SH.paused && SH.n < SH.steps.length - 1) showGo(SH.n + 1); });
}
function startShow() {
  if (!CITY || SH.on) return;
  SH.on = true; SH.paused = false; SH.steps = showSteps(CITY.ds);
  SH.prev = { sel: S.sel, sheet: S.sheet };
  if (!$('#search').hidden) closeSearch();
  toggleCityMenu(false);
  document.body.classList.add('show-on');
  $('#show').hidden = false;
  updOff();
  showGo(0);
}
function stopShow() {
  if (!SH.on) return;
  showCancel();
  SH.on = false;
  orbit(false);
  $('#bOrbit') && $('#bOrbit').setAttribute('aria-pressed', 'false');
  $('#show').hidden = true;
  document.body.classList.remove('show-on');
  S.sel = SH.prev ? SH.prev.sel : -1;
  if (isPhone() && SH.prev) S.sheet = SH.prev.sheet;
  setSheet(S.sheet);
  renderAll(); apply3D(); updOff();
}
function showGo(n) {
  if (!SH.on) return;
  n = clamp(n, 0, SH.steps.length - 1);
  showCancel();
  orbit(false);
  SH.n = n;
  const st = SH.steps[n];
  if (st.t === 'd') { S.sel = st.i; apply3D(); if (E.ok) flyDistrict(st.i, reduceMotion() ? 1 : 2500); }
  else { S.sel = -1; apply3D(); if (E.ok) homeView(reduceMotion() ? 1 : 2500); }
  renderShow();
  updOff();
  // slow turn once the flight has landed
  if (E.ok) SH.orb = anim(2600, () => {}, () => { SH.orb = null; if (SH.on && !SH.paused) { orbit(true); E.ctl.autoRotateSpeed = 0.25; } });
  if (!SH.paused) showArm(8000);
}
function showNext() { if (SH.n < SH.steps.length - 1) showGo(SH.n + 1); }
function showPrev() { if (SH.n > 0) showGo(SH.n - 1); }
function showPause() {
  if (!SH.on) return;
  SH.paused = !SH.paused;
  if (SH.paused) { const used = showNow() - SH.t0; showCancel(); SH.left = Math.max(1000, SH.left - used); orbit(false); }
  else { showArm(SH.left); if (E.ok) { orbit(true); E.ctl.autoRotateSpeed = 0.25; } }
  renderShow();
}
function renderShow() {
  const el = $('#show'), st = SH.steps[SH.n], N = SH.steps.length;
  let body = '';
  if (st.t === 'intro') {
    const n = CITY.ds.length;
    body = `<h1>${esc(cn(cityById(S.city)))}</h1><p class="shl">${L(`${n} ${CITY.zones ? plural(n, 'зона', 'зоны', 'зон') : plural(n, 'район', 'района', 'районов')}. Идём от самого комфортного к самому проблемному.`, `${n} ${CITY.zones ? 'zones' : 'districts'}, from the most comfortable to the most troubled.`)}</p>`;
  } else if (st.t === 'd') {
    const d = CITY.ds[st.i], pr = diagnose(d)[0], best = rankMeasures(st.i)[0];
    body = `<h1>${esc(dn(d))}</h1>
      <div class="shs"><b style="color:${lensInk('idx', d)}">${nf(d.idx, 0)}</b><span>${L('Индекс комфорта', 'Comfort index')}<br>${L(`${rankOf(st.i)}-е место из ${CITY.ds.length}`, `#${rankOf(st.i)} of ${CITY.ds.length}`)}</span></div>
      <dl class="shf"><div><dt>${L('Главная проблема', 'Main problem')}</dt><dd>${pr ? esc(PROB[pr.k].n(pr.s)) : L('Острых проблем нет', 'No pressing problems')}</dd></div>
      ${best && best.g > 0.05 ? `<div><dt>${L('Больше всего даст', 'Biggest gain')}</dt><dd>${esc(best.m.n())} <em>+${nf(best.g, 1)}</em></dd></div>` : ''}</dl>`;
  } else {
    const ds = CITY.ds.slice().sort((a, b) => b.idx - a.idx);
    body = `<h1>${L('Итог', 'Summary')}</h1><ol class="shr">${ds.map(d => `<li><span>${esc(dl(d))}</span><b style="color:${lensInk('idx', d)}">${nf(d.idx, 0)}</b></li>`).join('')}</ol>`;
  }
  el.innerHTML = `<button type="button" class="shnav prev" data-act="showprev" aria-label="${L('Назад', 'Back')}"></button><button type="button" class="shnav next" data-act="shownext" aria-label="${L('Дальше', 'Next')}"></button>
    <section class="shc" aria-live="polite">${body}
      <div class="shb"><span class="shp">${SH.n + 1} / ${N}</span>
        <button type="button" class="ib" data-act="showprev" aria-label="${L('Назад', 'Back')}" ${SH.n === 0 ? 'disabled' : ''}><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button>
        <button type="button" class="ib" data-act="showpause" aria-label="${SH.paused ? L('Продолжить', 'Resume') : L('Пауза', 'Pause')}"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${SH.paused ? 'M8 5l11 7-11 7z' : 'M8 5v14M16 5v14'}"/></svg></button>
        <button type="button" class="ib" data-act="shownext" aria-label="${L('Дальше', 'Next')}" ${SH.n === N - 1 ? 'disabled' : ''}><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button>
        <button type="button" class="ib" data-act="showstop" aria-label="${L('Выйти из показа', 'Leave the presentation')}"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
    </section>`;
}
// keys win over map navigation while the show runs (capture phase on window)
if (typeof window !== 'undefined') window.addEventListener('keydown', e => {
  if (!SH.on || e.altKey || e.ctrlKey || e.metaKey) return;
  const k = e.key, act = k === 'ArrowRight' || k === 'PageDown' || k === ' ' ? showNext : k === 'ArrowLeft' || k === 'PageUp' ? showPrev : k === 'p' || k === 'P' || k === 'з' || k === 'З' ? showPause : k === 'Escape' ? stopShow : null;
  if (!act) return;
  e.preventDefault(); e.stopPropagation();
  act();
}, true);
