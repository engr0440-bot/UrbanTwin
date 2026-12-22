import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const G = load(['gesture.js'], ['GEST', 'classifyTwo', 'pinchDelta', 'wheelScale', 'tiltLimit']);
const deg = d => (d * Math.PI) / 180;

test('GEST values from the spec', () => {
  assert.equal(G.GEST.DECIDE_PX, 12); assert.equal(G.GEST.TILT_DIST, 0.05); assert.ok(Math.abs(G.GEST.TILT_ANG - deg(5)) < 1e-12);
  assert.equal(G.GEST.NOTCH, 1.3); assert.equal(G.GEST.D_MIN, 40); assert.equal(G.GEST.D_MAX, 75000); assert.equal(G.GEST.CAM_MIN, 15);
});
test('two fingers moving up together → tilt', () => assert.equal(G.classifyTwo([[100, 400], [260, 400]], [[101, 370], [261, 371]]), 'tilt'));
test('fingers spreading → pinch', () => assert.equal(G.classifyTwo([[150, 400], [250, 400]], [[120, 405], [290, 395]]), 'pinch'));
test('fingers twisting → pinch', () => assert.equal(G.classifyTwo([[150, 400], [250, 400]], [[152, 385], [248, 415]]), 'pinch'));
test('fingers far apart, one starts first → pinch, not tilt', () => {
  assert.equal(G.classifyTwo([[200, 180], [200, 500]], [[200, 180], [200, 487]]), 'pinch');
  assert.equal(G.classifyTwo([[200, 180], [200, 500]], [[201, 193], [200, 498]]), 'pinch');
});
test('both fingers moved under 12 px → undecided', () => assert.equal(G.classifyTwo([[150, 400], [250, 400]], [[150, 395], [250, 395]]), null));
test('pinchDelta: spread to double distance halves the camera distance', () => {
  const r = G.pinchDelta([[100, 0], [200, 0]], [[50, 10], [250, 10]]);
  assert.equal(r.scale, 0.5); assert.equal(r.rot, 0); assert.equal(r.cx, 150); assert.equal(r.cy, 10); assert.equal(r.dx, 0); assert.equal(r.dy, 10);
});
test('pinchDelta: quarter turn', () => assert.ok(Math.abs(G.pinchDelta([[0, 0], [100, 0]], [[50, -50], [50, 50]]).rot - Math.PI / 2) < 1e-12));
test('wheel notch zooms by 1.3', () => { assert.equal(G.wheelScale(100, 0, false), 1.3); assert.ok(Math.abs(G.wheelScale(-100, 0, false) - 1 / 1.3) < 1e-12); });
test('wheel in lines counts 33 px per line', () => assert.ok(Math.abs(G.wheelScale(3, 1, false) - Math.pow(1.3, 0.99)) < 1e-12));
test('trackpad pinch (ctrl + wheel)', () => assert.ok(Math.abs(G.wheelScale(-10, 0, true) - Math.exp(-0.1)) < 1e-12));
test('tiltLimit: 77° near, 57° far, between in log distance', () => {
  assert.ok(Math.abs(G.tiltLimit(500) - deg(77)) < 1e-9); assert.ok(Math.abs(G.tiltLimit(50000) - deg(57)) < 1e-9);
  const mid = Math.sqrt(1000 * 30000);
  assert.ok(Math.abs(G.tiltLimit(mid) - deg(67)) < 1e-9);
});
