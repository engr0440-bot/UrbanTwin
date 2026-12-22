// ============ tour: while nobody touches the app, the camera circles the whole city and the layers take turns ============
// It starts a moment after a city opens if nothing has been touched since, and again after a long time untouched (the
// camera pulls back to the whole city first). Any touch, click, key or wheel stops it at once and puts back the layer
// that was on. A tap, or a press outside the map, also turns the map back to its usual view: the whole city, north up.
// The tap that stops the tour only wakes the map: it does not pick the district under it.
const TOUR = { on: false, last: 0, readyAt: 0, lensAt: 0, back: null, tap: null, eat: false, timer: 0,
  cfg: { entry: 2500, lens: 7000, long: 180000, speed: 0.45 } };
const TOUR_LENSES = ['idx', 'pm', 'lst', 'green', 'transit'];
// a city has opened: the entry tour counts from here
function tourReady() { TOUR.readyAt = performance.now(); }
function tourAllowed() {
  return !window.__UT_NOTOUR && E.ok && !!CITY && E.built && E.U.rise.value > 0.99 && !reduceMotion() && !document.hidden
    && introState() === 'done' && $('#welcome').hidden && !SH.on && !S.chatOpen && $('#search').hidden;
}
function tourStart() {
  TOUR.on = true;
  TOUR.back = { lens: S.lens };
  TOUR.lensAt = performance.now();
  document.body.classList.add('touring');
  if (S.sel >= 0) unselect();
  if (isPhone() && S.sheet !== 'peek') setSheet('peek');
  homeView(1600);
}
function tourStop() {
  if (!TOUR.on) return;
  TOUR.on = false;
  document.body.classList.remove('touring');
  orbit(false);
  if (TOUR.back && S.lens !== TOUR.back.lens) setLens(TOUR.back.lens);
  TOUR.back = null;
}
function tourTick() {
  const now = performance.now();
  if (TOUR.on) {
    if (!tourAllowed()) { tourStop(); return; }
    // circle once the flight to the whole city has landed
    if (!E.fly && !E.ctl.autoRotate) { orbit(true); E.ctl.autoRotateSpeed = TOUR.cfg.speed; }
    if (now - TOUR.lensAt >= TOUR.cfg.lens) {
      TOUR.lensAt = now;
      setLens(TOUR_LENSES[(TOUR_LENSES.indexOf(S.lens) + 1) % TOUR_LENSES.length], true);
    }
    return;
  }
  if (!TOUR.readyAt || E.fly || !tourAllowed()) return;
  const entry = TOUR.last < TOUR.readyAt && now - TOUR.readyAt >= TOUR.cfg.entry;
  const long = now - Math.max(TOUR.last, TOUR.readyAt) >= TOUR.cfg.long;
  if (entry || long) tourStart();
}
// every press, key or wheel counts as someone using the app
function tourInput(e) {
  TOUR.last = performance.now();
  // a second finger: the touch that stopped the tour was the start of a pinch, not a tap
  if (e.type === 'pointerdown' && TOUR.tap) { TOUR.tap = null; TOUR.eat = false; return; }
  if (!TOUR.on) return;
  const onMap = e.type === 'pointerdown' && E.R && e.target === E.R.domElement;
  tourStop();
  if (e.type !== 'pointerdown') return;
  // on the map, wait for the finger to lift: a tap turns the map north, a drag is the person steering it
  if (onMap) { TOUR.tap = { x: e.clientX, y: e.clientY, id: e.pointerId }; TOUR.eat = true; }
  else homeView(700);
}
function tourUp(e) {
  const t = TOUR.tap;
  if (!t || e.pointerId !== t.id) return;
  TOUR.tap = null;
  if (Math.hypot(e.clientX - t.x, e.clientY - t.y) < 10) homeView(700);
  else TOUR.eat = false;
}
// the map tap that ended the tour must not also pick a district
function tourEatsTap() { if (!TOUR.eat) return false; TOUR.eat = false; return true; }
function initTour() {
  ['pointerdown', 'keydown', 'wheel'].forEach(t => window.addEventListener(t, tourInput, { capture: true, passive: true }));
  window.addEventListener('pointerup', tourUp, true);
  clearInterval(TOUR.timer);
  TOUR.timer = setInterval(tourTick, 250);
}
