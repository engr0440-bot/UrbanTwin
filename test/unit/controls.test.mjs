import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

// The map controller on a plain camera state: wheel events in, camera distance out, on a virtual clock.
function rig(d0 = 10000) {
  const T = { now: 0 }, cam = { x: 0, z: 0, d: d0, p: 0.5, a: 0 };
  const { MapCtl } = load(['core.js', 'gesture.js', 'controls.js'], ['MapCtl'], {
    window: { THREE: { Vector3: class { constructor() { this.x = this.y = this.z = 0; } } }, addEventListener() {} },
    document: { addEventListener() {} },
    E: { anims: [], manual: true },
    clock: () => T.now, camState: () => ({ ...cam }), setCam: s => Object.assign(cam, s),
    groundAt: () => [0, 0], hT: () => 0, anim: () => ({}), requestRender() {}, homeView() {}, viewShift: () => ({ x: 0, z: 0 }), panelOffset: () => ({ l: 0, r: 0, t: 0, b: 0 })
  });
  const ctl = new MapCtl({ fov: 45 }, { style: {}, addEventListener() {}, clientWidth: 1440, clientHeight: 900 });
  const frame = () => { T.now += 16; ctl.update(); };
  const wheel = (deltaY, ctrlKey = false) => ctl.wheel({ deltaY, deltaMode: 0, ctrlKey, clientX: 720, clientY: 450, preventDefault() {} });
  const settle = () => { for (let k = 0; k < 300; k++) frame(); };
  return { cam, frame, wheel, settle, d0 };
}
const near = (got, want, tol = 0.01) => Math.abs(got / want - 1) < tol;

test('two wheel notches that arrive before a frame both count', () => {
  const r = rig();
  r.wheel(100); r.wheel(100);
  r.settle();
  assert.ok(near(r.cam.d / r.d0, 1.3 ** 2), `d ×${(r.cam.d / r.d0).toFixed(3)}, want ×${(1.3 ** 2).toFixed(3)}`);
});
test('five wheel notches 32 ms apart all count', () => {
  const r = rig();
  for (let k = 0; k < 5; k++) { r.wheel(-100); r.frame(); r.frame(); }
  r.settle();
  assert.ok(near(r.cam.d / r.d0, 1.3 ** -5), `d ×${(r.cam.d / r.d0).toFixed(3)}, want ×${(1.3 ** -5).toFixed(3)}`);
});
test('a trackpad pinch of 60 small events zooms by the whole gesture', () => {
  const r = rig();
  for (let k = 0; k < 60; k++) { r.wheel(-5, true); r.frame(); }
  r.settle();
  assert.ok(near(r.cam.d / r.d0, Math.exp(-3)), `d ×${(r.cam.d / r.d0).toFixed(3)}, want ×${Math.exp(-3).toFixed(3)}`);
});

// Fingers on the map: down/move/up as the browser reports them, on the same virtual clock. The camera looks straight at a
// flat ground, 1 px = 1 m at d = 1000, so what a gesture should do can be worked out by hand.
// `back`: how far the middle of the screen lies behind the middle of the clear map, metres (a sheet covers the lower part).
function hand(d0 = 10000, { half = 1e6, back = 0 } = {}) {
  const T = { now: 1000 }, cam = { x: 0, z: 0, d: d0, p: 0, a: 0 }, E = { anims: [], manual: true, fly: null, C: { bbox: [-half, -half, half, half] } }, log = { taps: [], anims: [], starts: 0 };
  const { MapCtl, GEST } = load(['core.js', 'gesture.js', 'controls.js'], ['MapCtl', 'GEST'], {
    window: { THREE: { Vector3: class { constructor() { this.x = this.y = this.z = 0; } } }, addEventListener() {} },
    document: { addEventListener() {} }, matchMedia: () => ({ matches: false }),
    E, clock: () => T.now, camState: () => ({ ...cam }), setCam: s => Object.assign(cam, s),
    groundAt: () => null, hT: () => -1e6, panelOffset: () => ({ l: 0, r: 0, t: 0, b: 0 }),
    viewShift: (d, p, a) => ({ x: back * Math.sin(a), z: back * Math.cos(a) }),
    cancelFly: () => { E.fly = null; },
    anim: (ms, fn, done) => { const a = { t0: T.now, ms, fn, done }; E.anims.push(a); log.anims.push(a); return a; },
    requestRender() {}, homeView() { log.home = (log.home || 0) + 1; }
  });
  const ctl = new MapCtl({ fov: 30 }, { style: {}, addEventListener() {}, setPointerCapture() {}, clientWidth: 400, clientHeight: 800 });
  ctl.planeAt = (x, y) => [cam.x + ((x - 200) * cam.d) / 1000, cam.z + ((y - 400) * cam.d) / 1000];
  ctl.onTap = (x, y) => log.taps.push([x, y]);
  ctl.addEventListener('start', () => { log.starts++; });
  const on = new Set();
  const ev = (id, x, y, o) => ({ pointerId: id, pointerType: 'touch', isPrimary: !on.size || (on.size === 1 && on.has(id)), button: 0, clientX: x, clientY: y, preventDefault() {}, ...o });
  const h = {
    T, cam, E, ctl, log, GEST, d0,
    down(id, x, y) { const e = ev(id, x, y); on.add(id); ctl.down(e); },
    downOff(id, x, y) { const e = ev(id, x, y, { target: {} }); on.add(id); ctl.downOff(e); },   // a finger on the layer bar, the sheet or a button
    move(id, x, y) { ctl.move(ev(id, x, y)); },
    up(id, x, y) { const e = ev(id, x, y); on.delete(id); ctl.up(e); },
    lost(id) { on.delete(id); },   // the finger is gone and the page was never told
    wait(ms) { for (let k = 0; k < ms; k += 16) { T.now += 16; ctl.update(); E.anims = E.anims.filter(a => { const t = Math.min(1, (T.now - a.t0) / a.ms); a.fn(t); if (t >= 1) { a.done && a.done(); return false; } return true; }); } },
    // two fingers from `r0` px apart to `r1` px in `steps` steps; `still`: the first finger does not move
    pinch(r0, r1, { steps = 10, still = false, ms = 16 } = {}) {
      h.down(1, still ? 200 : 200 - r0 / 2, 400); h.wait(ms); h.down(2, still ? 200 + r0 : 200 + r0 / 2, 400);
      for (let k = 1; k <= steps; k++) { const r = r0 + ((r1 - r0) * k) / steps; h.wait(ms); if (!still) h.move(1, 200 - r / 2, 400); h.move(2, still ? 200 + r : 200 + r / 2, 400); }
      return cam.d;
    }
  };
  return h;
}
test('a quick pinch with the thumb held still is not a tap', () => {
  const h = hand();
  h.pinch(80, 160, { still: true, steps: 6 });
  h.up(2, 360, 400); h.wait(16); h.up(1, 200, 400);
  h.wait(600);
  assert.deepEqual(h.log.taps, [], 'no district is picked under the thumb');
});
test('a finger the page never heard lift does not block the next pinch', () => {
  const h = hand();
  h.down(7, 60, 700); h.lost(7); h.wait(400);
  const d0 = h.cam.d, d1 = h.pinch(80, 160);
  assert.ok(near(d1 / d0, 0.5, 0.03), `d ×${(d1 / d0).toFixed(3)}, want ×0.5`);
});
test('a third finger touching the glass does not stop a pinch', () => {
  const h = hand();
  h.pinch(80, 120);
  const d0 = h.cam.d;
  h.down(3, 380, 760);
  for (let k = 1; k <= 8; k++) { h.wait(16); h.move(1, 140 - 5 * k, 400); h.move(2, 260 + 5 * k, 400); }
  assert.ok(near(h.cam.d / d0, 120 / 200, 0.03), `d ×${(h.cam.d / d0).toFixed(3)}, want ×0.6`);
});
test('fingers win over a camera flight', () => {
  const h = hand();
  h.down(1, 160, 400); h.down(2, 240, 400);
  h.E.fly = { flight: true };   // the city has just finished loading and the camera sets off for its usual view
  for (let k = 1; k <= 6; k++) { h.wait(16); h.move(1, 160 - 8 * k, 400); h.move(2, 240 + 8 * k, 400); }
  assert.equal(h.E.fly, null, 'the flight stops when the fingers move');
  assert.ok(h.cam.d < 10000 * 0.6, `and the pinch zooms: d ${h.cam.d.toFixed(0)}`);
});
test('at the closest zoom the map gives a little under the fingers and springs back', () => {
  const h = hand();
  h.cam.d = h.GEST.D_MIN;
  const seen = [];
  h.down(1, 180, 400); h.down(2, 220, 400);
  for (let k = 1; k <= 12; k++) { h.wait(16); h.move(1, 180 - 10 * k, 400); h.move(2, 220 + 10 * k, 400); seen.push(h.cam.d); }
  const low = Math.min(...seen);
  assert.ok(low < h.GEST.D_MIN * 0.95 && low > h.GEST.D_MIN * 0.65, `it gives, but not far: ${low.toFixed(0)} m of ${h.GEST.D_MIN}`);
  assert.ok(new Set(seen.map(d => d.toFixed(2))).size > 6, 'every movement of the fingers moves the picture');
  h.up(1, 60, 400); h.up(2, 340, 400);
  h.wait(600);
  assert.ok(near(h.cam.d, h.GEST.D_MIN, 0.001), `and springs back: ${h.cam.d.toFixed(1)}`);
});
test('the farthest zoom gives and springs back too', () => {
  const h = hand();
  h.cam.d = h.GEST.D_MAX;
  h.pinch(300, 100);
  assert.ok(h.cam.d > h.GEST.D_MAX * 1.05 && h.cam.d < h.GEST.D_MAX * 1.5, `it gives: ${h.cam.d.toFixed(0)}`);
  h.up(1, 150, 400); h.up(2, 250, 400);
  h.wait(600);
  assert.ok(near(h.cam.d, h.GEST.D_MAX, 0.001), `and springs back: ${h.cam.d.toFixed(0)}`);
});
test('a fast pinch glides on for a moment, a finished one stays put', () => {
  const quick = hand();
  quick.pinch(80, 200, { steps: 8 });
  const d1 = quick.cam.d;
  quick.up(1, 100, 400); quick.wait(16); quick.up(2, 300, 400);
  quick.wait(1000);
  const k = quick.cam.d / d1;
  assert.ok(k < 0.95 && k > 0.6, `glides on: ×${k.toFixed(2)}`);
  const slow = hand();
  slow.pinch(80, 200, { steps: 8 });
  slow.wait(150);                       // the fingers rest before they leave
  const d2 = slow.cam.d;
  slow.up(1, 100, 400); slow.wait(16); slow.up(2, 300, 400);
  slow.wait(1000);
  assert.ok(near(slow.cam.d, d2, 0.001), `stays: ${d2.toFixed(0)} → ${slow.cam.d.toFixed(0)}`);
});
test('a new touch stops the glide at once', () => {
  const h = hand();
  h.pinch(80, 200, { steps: 8 });
  h.up(1, 100, 400); h.up(2, 300, 400);
  h.wait(32);
  h.down(3, 200, 300);
  const d = h.cam.d;
  h.wait(300);
  assert.ok(near(h.cam.d, d, 0.0001), 'the map stands still under the finger');
});
test('one hand: a double tap held and slid down zooms in, slid up zooms out', () => {
  for (const [dir, want] of [[1, 'in'], [-1, 'out']]) {
    const h = hand();
    h.down(1, 200, 400); h.wait(32); h.up(1, 200, 400); h.wait(96);
    h.down(1, 202, 402);
    const d0 = h.cam.d;
    for (let k = 1; k <= 10; k++) { h.wait(16); h.move(1, 202, 402 + dir * 12 * k); }
    const r = h.cam.d / d0;
    assert.ok(want === 'in' ? r < 0.5 && r > 0.2 : r > 2 && r < 5, `slid 120 px ${want}: ×${r.toFixed(2)}`);
    h.up(1, 202, 402 + dir * 120);
    h.wait(700);
    assert.ok(near(h.cam.d / d0, r, 0.02), 'no extra double-tap zoom when the finger leaves');
    assert.deepEqual(h.log.taps, [], 'no district is picked');
  }
});
test('a plain double tap still zooms in by two', () => {
  const h = hand();
  const d0 = h.cam.d;
  h.down(1, 200, 400); h.wait(32); h.up(1, 200, 400); h.wait(96);
  h.down(1, 202, 402); h.wait(32); h.up(1, 202, 402);
  h.wait(700);
  assert.ok(near(h.cam.d / d0, 0.5, 0.01), `×${(h.cam.d / d0).toFixed(2)}`);
  assert.deepEqual(h.log.taps, []);
});
// two fingers spread from 80 to 200 px apart, whoever caught them first
const spread = h => { for (let k = 1; k <= 10; k++) { h.wait(16); h.move(1, 200 - 40 - 6 * k, 400); h.move(2, 200 + 40 + 6 * k, 400); } };
test('a pinch works when the second finger lands on the layer bar or a button', () => {
  const h = hand();
  h.down(1, 160, 400); h.wait(40); h.downOff(2, 240, 400);
  spread(h);
  assert.ok(near(h.cam.d / h.d0, 80 / 200, 0.02), `zoom ×${(h.cam.d / h.d0).toFixed(2)}, want ×0.40`);
});
test('a pinch works when the first finger landed on the layer bar or a button', () => {
  const h = hand();
  h.downOff(1, 160, 400); h.wait(60); h.down(2, 240, 400);
  spread(h);
  assert.ok(near(h.cam.d / h.d0, 80 / 200, 0.02), `zoom ×${(h.cam.d / h.d0).toFixed(2)}, want ×0.40`);
  h.up(1, 100, 400); h.up(2, 300, 400);
  h.down(3, 200, 300); h.wait(16); h.move(3, 200, 340);
  assert.equal(h.ctl.mode, 'pan', 'and the next single finger drags as usual');
});
test('a thumb resting on the edge of the phone does not turn a drag into a zoom', () => {
  const h = hand();
  h.downOff(1, 10, 700); h.wait(900);
  h.down(2, 200, 400);
  for (let k = 1; k <= 8; k++) { h.wait(16); h.move(2, 200 + 6 * k, 400); }
  assert.equal(h.cam.d, h.d0, 'no zoom');
  assert.ok(h.cam.x < -100, `the map follows the finger: ${h.cam.x.toFixed(0)}`);
});
// The map ends 800 m past the city. 1 px = 10 m here (d = 10000), and the finger drags the ground along.
const drag = (h, from, to, steps = 10) => { h.down(1, ...from); const seen = []; for (let k = 1; k <= steps; k++) { h.wait(16); h.move(1, from[0] + ((to[0] - from[0]) * k) / steps, from[1] + ((to[1] - from[1]) * k) / steps); seen.push([h.cam.x, h.cam.z]); } return seen; };
test('past the edge of the city the map follows the finger less and less, and comes back', () => {
  const h = hand(10000, { half: 5000 });
  h.cam.x = 5500;
  const x = drag(h, [380, 400], [60, 400], 16).map(p => p[0]);
  assert.ok(x.every((v, i) => !i || v > x[i - 1] + 1), 'every movement of the finger moves the picture: ' + x.map(Math.round));
  assert.ok(x.at(-1) > 6100 && x.at(-1) < 7600, `held back: ${x.at(-1).toFixed(0)} m, the finger went 3200 m from 5500`);
  h.wait(200); h.up(1, 60, 400); h.wait(700);
  assert.ok(near(h.cam.x, 5800, 0.002), `back to the edge: ${h.cam.x.toFixed(0)}`);
});
test('a fling into the edge of the city ends at the edge', () => {
  const h = hand(10000, { half: 5000 });
  h.cam.x = 5000;
  drag(h, [380, 400], [300, 400], 4); h.up(1, 300, 400);
  h.wait(2500);
  assert.ok(near(h.cam.x, 5800, 0.002), `${h.cam.x.toFixed(0)}`);
});
test('the edge is counted from the middle of the clear map: a lifted sheet does not lock the far side of the city', () => {
  const h = hand(10000, { half: 5000, back: 3000 });
  h.cam.z = 3000;   // the city's own middle stands above the sheet
  drag(h, [200, 700], [200, 260], 20); h.wait(200); h.up(1, 200, 260); h.wait(700);
  assert.ok(near(h.cam.z, 7400, 0.01), `the southern edge came up into view: ${h.cam.z.toFixed(0)}, want 7400`);
});
test('Q and E, and the slow circle, turn about the middle of the clear map', () => {
  const h = hand(10000, { back: 3000 }), mid = () => [h.cam.x - 3000 * Math.sin(h.cam.a), h.cam.z - 3000 * Math.cos(h.cam.a)];
  h.cam.z = 3000;
  h.ctl.key({ key: 'e', code: 'KeyE', target: null, preventDefault() {} });
  assert.ok(Math.abs(h.cam.a) > 0.2 && Math.hypot(...mid()) < 1, `E: ${mid().map(Math.round)}`);
  h.ctl.autoRotate = true; h.ctl.autoRotateSpeed = 10; h.wait(2000);
  assert.ok(Math.abs(h.cam.a) > 1 && Math.hypot(...mid()) < 1, `the circle: ${mid().map(Math.round)}`);
});
test('quick presses of + all count', () => {
  const h = hand(), plus = () => h.ctl.key({ key: '+', code: 'Equal', target: null, preventDefault() {} });
  plus(); h.wait(90); plus(); h.wait(90); plus(); h.wait(900);
  assert.ok(near(h.cam.d / h.d0, 1.5 ** -3), `d ×${(h.cam.d / h.d0).toFixed(3)}, want ×${(1.5 ** -3).toFixed(3)}`);
});
test('letter keys go by their place on the keyboard: a Russian layout works too', () => {
  const h = hand(), press = (key, code) => h.ctl.key({ key, code, target: null, preventDefault() {} });
  press('р', 'KeyH');
  assert.equal(h.log.home, 1, 'H brings back the whole city');
  press('у', 'KeyE');
  assert.ok(h.cam.a > 0.2, 'E turns the map');
  press('+', 'Equal'); h.wait(600);
  assert.ok(h.cam.d < h.d0 * 0.7, 'and + zooms');
});
test('an app put away in the middle of a gesture past the edge comes back to the city', () => {
  const h = hand(10000, { half: 5000 });
  h.cam.x = 5500;
  drag(h, [380, 400], [60, 400], 16);
  assert.ok(h.cam.x > 6000, 'past the edge');
  h.ctl.release(); h.lost(1);   // the page was hidden: the fingers are gone and no event tells of it
  h.wait(700);
  assert.ok(near(h.cam.x, 5800, 0.002), `back to the edge: ${h.cam.x.toFixed(0)}`);
});
