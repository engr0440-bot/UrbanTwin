// ============ presentation mode: a guided flight over the city for a talk or a defence ============
// intro → districts from the most to the least comfortable → final ranking; 8 s per step unless paused
function showSteps(ds) {
  return [{ t: 'intro' }, ...ds.slice().sort((a, b) => b.idx - a.idx).map(d => ({ t: 'd', i: d.i })), { t: 'final' }];
}

const SH = { on: false, n: 0, paused: false, steps: [], adv: null, orb: null, left: 8000, t0: 0, prev: null, narr: false, speaking: false, tok: 0 };
let TTS = null;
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
function advCancel() { const a = SH.adv; if (!a) return; if (a.h) clearTimeout(a.h); E.anims = E.anims.filter(x => x !== a); SH.adv = null; }
// auto-advance after `ms`; `total` is the step's full time, so a resumed step keeps its place on the bar
function showArm(ms, total) {
  SH.t0 = showNow(); SH.left = ms; SH.total = total || ms;
  SH.adv = showTimer(ms, () => { SH.adv = null; if (SH.on && !SH.paused && SH.n < SH.steps.length - 1) showGo(SH.n + 1); });
  showBar();
}
// the thin bar above the controls: fills over the time left, holds on pause, breathes while Claude speaks
function showBar() {
  const w = $('#show .shprog'), i = w && w.firstElementChild;
  if (!i) return;
  i.getAnimations().forEach(a => a.cancel());
  const last = SH.n >= SH.steps.length - 1;
  w.classList.toggle('talk', SH.speaking && !last);
  w.classList.toggle('run', SH.speaking && !SH.paused);
  i.style.transform = '';
  if (last || SH.speaking) { if (last) i.style.transform = 'scaleX(0)'; return; }
  const total = SH.total || 8000, left = SH.paused || !SH.adv ? SH.left : Math.max(0, SH.left - (showNow() - SH.t0));
  const f = clamp(1 - left / total, 0, 1);
  if (SH.paused || !SH.adv || left <= 0) { i.style.transform = `scaleX(${f})`; return; }
  i.style.transform = 'scaleX(1)';
  i.animate([{ transform: `scaleX(${f})` }, { transform: 'scaleX(1)' }], { duration: left, easing: 'linear' });
}
function startShow() {
  if (!CITY || SH.on) return;
  SH.on = true; SH.paused = false; SH.steps = showSteps(CITY.ds); SH.rn = -1; SH.n = 0;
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
  if (TTS && SH.narr) { SH.tok++; SH.speaking = false; try { TTS.stop(); } catch (e) { /* already quiet */ } }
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
  SH.bk = n < SH.n;
  SH.n = n;
  SH.left = SH.total = 8000; SH.t0 = showNow();
  const st = SH.steps[n];
  if (st.t === 'd') { S.sel = st.i; apply3D(); if (E.ok) flyDistrict(st.i, reduceMotion() ? 1 : 2500); }
  else { S.sel = -1; apply3D(); if (E.ok) homeView(reduceMotion() ? 1 : 2500); }
  renderShow();
  updOff();
  // slow turn once the flight has landed
  if (E.ok) SH.orb = anim(2600, () => {}, () => { SH.orb = null; if (SH.on && !SH.paused) { orbit(true); E.ctl.autoRotateSpeed = 0.25; } });
  if (!narrate(n) && !SH.paused) showArm(8000);
}
// narration: Claude reads each step aloud and the show moves on once the words are spoken
function narrText(st) {
  const N = CITY.ds.length, city = cn(cityById(S.city));
  if (st.t === 'intro') return L(`${city}. ${N} ${CITY.zones ? plural(N, 'зона', 'зоны', 'зон') : plural(N, 'район', 'района', 'районов')}. Идём от самого комфортного к самому проблемному.`, `${city}. ${N} ${CITY.zones ? 'zones' : 'districts'}, from the most comfortable to the most troubled.`, `${city}. ${N} ${CITY.zones ? 'аймақ' : 'аудан'}. Ең жайлысынан бастап ең мәселелісіне дейін көреміз.`);
  if (st.t === 'd') {
    const d = CITY.ds[st.i], pr = diagnose(d)[0], best = rankMeasures(st.i)[0], r = rankOf(st.i);
    return [L(`${dn(d)}. Индекс комфорта ${nf(d.idx, 0)}, ${r}-е место из ${N}.`, `${dn(d)}. Comfort index ${nf(d.idx, 0)}, number ${r} of ${N}.`, `${dn(d)}. Жайлылық индексі ${nf(d.idx, 0)}, ${N} ішінен ${r}-орын.`),
      pr ? L(`Главная проблема: ${PROB[pr.k].n(pr.s)}.`, `Main problem: ${PROB[pr.k].n(pr.s)}.`, `Басты мәселе: ${PROB[pr.k].n(pr.s)}.`) : L('Острых проблем нет.', 'No pressing problems.', 'Өткір мәселе жоқ.'),
      best && best.g > 0.05 ? L(`Больше всего даст: ${best.m.n()}, плюс ${nf(best.g, 1)} балла к индексу.`, `Biggest gain: ${best.m.n()}, plus ${nf(best.g, 1)} points.`, `Ең көп пайда береді: ${best.m.n()}, индекске қосымша ${nf(best.g, 1)} ұпай.`) : ''].filter(Boolean).join(' ');
  }
  const ds = CITY.ds.slice().sort((a, b) => b.idx - a.idx), a = ds[0], z = ds[ds.length - 1];
  return L(`Итог. Самый комфортный — ${dn(a)}, индекс ${nf(a.idx, 0)}. Самый проблемный — ${dn(z)}, индекс ${nf(z.idx, 0)}.`, `Summary. The most comfortable is ${dn(a)}, index ${nf(a.idx, 0)}. The most troubled is ${dn(z)}, index ${nf(z.idx, 0)}.`, `Қорытынды. Ең жайлысы — ${dn(a)}, индекс ${nf(a.idx, 0)}. Ең мәселелісі — ${dn(z)}, индекс ${nf(z.idx, 0)}.`);
}
function narrate(n) {
  if (!TTS || !SH.narr || !SH.on) return false;
  const my = ++SH.tok;
  SH.speaking = true;
  let p;
  try { p = TTS.speak(narrText(SH.steps[n]), { language: S.lang }); } catch (e) { p = Promise.reject(e); }
  showBar();
  const after = ms => { if (SH.tok !== my) return; SH.speaking = false; SH.left = SH.total = ms; if (SH.on && SH.n === n && !SH.paused) showArm(ms); else showBar(); };
  Promise.resolve(p).then(() => after(1200), e => {
    if (SH.tok !== my) return;
    // the viewer turned the voice off: hide the control and keep the usual pace
    if (e && e.code === 'not_granted') { TTS = null; SH.narr = false; renderShow(); after(6000); }
    else after(4000);
  });
  return true;
}
function showNarr() {
  if (!TTS || !SH.on) return;
  SH.narr = !SH.narr;
  saveState();
  advCancel();
  if (SH.narr) narrate(SH.n);
  else { SH.tok++; SH.speaking = false; try { TTS.stop(); } catch (e) { /* already quiet */ } if (!SH.paused) showArm(6000); }
  renderShow();
}
// the speaker icon follows the voice; a stop from Claude's own controls turns narration off
function onTtsState(st) {
  const s = st && st.state;
  document.body.classList.toggle('talking', s === 'speaking');
  if (s === 'idle' && st.reason === 'viewer_stopped' && SH.on && SH.narr) {
    SH.narr = false; SH.tok++; SH.speaking = false; saveState();
    if (!SH.paused && !SH.adv) showArm(6000);
    renderShow();
  }
}
function showNext() { if (SH.n < SH.steps.length - 1) showGo(SH.n + 1); }
function showPrev() { if (SH.n > 0) showGo(SH.n - 1); }
function showPause() {
  if (!SH.on) return;
  SH.paused = !SH.paused;
  if (SH.paused) { const used = showNow() - SH.t0; showCancel(); SH.left = Math.max(1000, SH.left - used); orbit(false); if (SH.speaking && TTS) TTS.pause(); }
  else { if (SH.speaking && TTS) TTS.resume(); else showArm(SH.left, SH.total); if (E.ok) { orbit(true); E.ctl.autoRotateSpeed = 0.25; } }
  renderShow();
}
function renderShow() {
  const el = $('#show'), st = SH.steps[SH.n], N = SH.steps.length, last = SH.n === N - 1;
  let body = '';
  const size = t => `style="--w:${Math.max(...String(t).split(/\s+/).map(w => w.length))}"`;
  if (st.t === 'intro') {
    const n = CITY.ds.length, c = cn(cityById(S.city));
    body = `<h1 ${size(c)}>${esc(c)}</h1><p class="shl">${L(`${n} ${CITY.zones ? plural(n, 'зона', 'зоны', 'зон') : plural(n, 'район', 'района', 'районов')}. Идём от самого комфортного к самому проблемному.`, `${n} ${CITY.zones ? 'zones' : 'districts'}, from the most comfortable to the most troubled.`, `${n} ${CITY.zones ? 'аймақ' : 'аудан'}. Ең жайлысынан бастап ең мәселелісіне дейін көреміз.`)}</p>
      <p class="shk">${L('Как читать столбики: ширина — вес показателя, высота — результат района. Чем больше закрашено, тем выше индекс комфорта.', 'How to read the bars: width is the indicator’s weight, height is the district’s result. The more is filled, the higher the comfort index.', 'Бағандарды қалай оқу керек: ені — көрсеткіштің салмағы, биіктігі — ауданның нәтижесі. Неғұрлым көп боялса, жайлылық индексі соғұрлым жоғары.')}</p>`;
  } else if (st.t === 'd') {
    const d = CITY.ds[st.i], pr = diagnose(d)[0], best = rankMeasures(st.i)[0], name = cap(dn(d));
    body = `<h1 ${size(name)}>${esc(name)}</h1>
      <div class="shs"><b>${nf(d.idx, 0)}</b><span>${L('Индекс комфорта', 'Comfort index', 'Жайлылық индексі')}<br>${L(`${rankOf(st.i)}-е место из ${CITY.ds.length}`, `#${rankOf(st.i)} of ${CITY.ds.length}`, `${CITY.ds.length} ішінен ${rankOf(st.i)}-орын`)}</span></div>
      ${skyline(d, null, true)}
      <p class="shk">${L('Под чертой — в среднем по городу', 'Below the line: the city average', 'Сызық астында — қала орташасы')}</p>
      <dl class="shf"><div><dt>${L('Главная проблема', 'Main problem', 'Басты мәселе')}</dt><dd>${pr ? esc(PROB[pr.k].n(pr.s)) : L('Острых проблем нет', 'No pressing problems', 'Өткір мәселе жоқ')}</dd></div>
      ${best && best.g > 0.05 ? `<div><dt>${L('Больше всего даст', 'Biggest gain', 'Ең көп пайда береді')}</dt><dd>${esc(best.m.n())} <em>+${nf(best.g, 1)}</em></dd></div>` : ''}</dl>`;
  } else {
    const ds = CITY.ds.slice().sort((a, b) => b.idx - a.idx);
    body = `<h1>${L('Итог', 'Summary', 'Қорытынды')}</h1><ol class="shr">${ds.map(d => `<li><span>${esc(dl(d))}</span>${skyMini(d, 90, 30)}<b class="ix" style="${ixStyle(d)}">${nf(d.idx, 0)}</b></li>`).join('')}</ol>`;
  }
  // content slides in only when the step changes, not when pause or the voice re-draws the card
  const enter = SH.rn !== SH.n && !reduceMotion();
  SH.rn = SH.n;
  const back = document.activeElement && el.contains(document.activeElement) ? document.activeElement.dataset.act : '';
  // the bar on top is cut into the show's steps; the current one fills over the time left
  el.innerHTML = `<button type="button" class="shnav prev" data-act="showprev" tabindex="-1" aria-hidden="true"></button><button type="button" class="shnav next" data-act="shownext" tabindex="-1" aria-hidden="true"></button>
    <section class="shc${enter ? ' enter' : ''}${enter && SH.bk ? ' bk' : ''}" aria-live="polite">
      <div class="shsegs" aria-hidden="true">${SH.steps.map((_, j) => (j === SH.n ? '<div class="shprog"><i></i></div>' : `<span${j < SH.n ? ' class="ok"' : ''}></span>`)).join('')}</div>
      <div class="shm">${body}</div>
      <div class="shb"><span class="shp">${SH.n + 1} / ${N}</span>
        <button type="button" class="ib" data-act="showprev" aria-label="${L('Назад', 'Back', 'Артқа')}" ${SH.n === 0 ? 'disabled' : ''}>${ico('back')}</button>
        <button type="button" class="ib" data-act="showpause" aria-label="${SH.paused ? L('Продолжить', 'Resume', 'Жалғастыру') : L('Пауза', 'Pause', 'Үзіліс')}"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${SH.paused ? 'M8 5l11 7-11 7z' : 'M8 5v14M16 5v14'}"/></svg></button>
        <button type="button" class="ib" data-act="shownext" aria-label="${L('Дальше', 'Next', 'Әрі қарай')}" ${last ? 'disabled' : ''}>${ico('next')}</button>
        ${TTS ? `<button type="button" class="ib spk" data-act="shownarr" aria-pressed="${SH.narr}" aria-label="${L('Озвучка голосом Claude', 'Narration in Claude\'s voice', 'Claude дауысымен оқу')}" title="${L('Озвучка голосом Claude', 'Narration in Claude\'s voice', 'Claude дауысымен оқу')}"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M11 5L6 9H3v6h3l5 4V5z"/>${SH.narr ? '<path class="wv" d="M15.5 8.5a5 5 0 0 1 0 7"/><path class="wv w2" d="M18.5 5.5a9 9 0 0 1 0 13"/>' : '<path d="M22 9l-6 6M16 9l6 6"/>'}</svg></button>` : ''}
        <button type="button" class="ib" data-act="showstop" aria-label="${L('Выйти из презентации', 'Leave the presentation', 'Көрсетілімнен шығу')}">${ico('close')}</button></div>
    </section>`;
  if (back) { const b = el.querySelector(`.shb [data-act="${back}"]`); if (b && !b.disabled) b.focus(); }
  if (enter && st.t === 'd') countUp(el.querySelector('.shs b'), CITY.ds[st.i].idx, 900);
  showBar();
}
// keys win over map navigation while the show runs (capture phase on window)
if (typeof window !== 'undefined') window.addEventListener('keydown', e => {
  if (!SH.on || e.altKey || e.ctrlKey || e.metaKey) return;
  const k = e.key, act = k === 'ArrowRight' || k === 'PageDown' || k === ' ' ? showNext : k === 'ArrowLeft' || k === 'PageUp' ? showPrev : k === 'p' || k === 'P' || k === 'з' || k === 'З' ? showPause : k === 'Escape' ? stopShow : null;
  if (!act) return;
  e.preventDefault(); e.stopPropagation();
  act();
}, true);
