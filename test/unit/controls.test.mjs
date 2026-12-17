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
    groundAt: () => [0, 0], hT: () => 0, anim: () => ({}), requestRender() {}, homeView() {}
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
