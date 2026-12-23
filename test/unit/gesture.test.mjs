import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const G = load(['gesture.js'], ['GEST', 'classifyTwo', 'pinchDelta', 'wheelScale', 'tiltLimit', 'fitOutline', 'hull']);
const deg = d => (d * Math.PI) / 180;

test('GEST values from the spec', () => {
  assert.equal(G.GEST.DECIDE_PX, 12); assert.equal(G.GEST.TILT_DIST, 0.05); assert.ok(Math.abs(G.GEST.TILT_ANG - deg(5)) < 1e-12);
  assert.equal(G.GEST.NOTCH, 1.3); assert.equal(G.GEST.D_MIN, 180); assert.equal(G.GEST.D_MAX, 75000); assert.equal(G.GEST.CAM_MIN, 15);
});
test('two fingers moving up together → tilt', () => assert.equal(G.classifyTwo([[100, 400], [260, 400]], [[101, 370], [261, 371]]), 'tilt'));
test('fingers spreading → pinch', () => assert.equal(G.classifyTwo([[150, 400], [250, 400]], [[120, 405], [290, 395]]), 'pinch'));
test('fingers twisting → pinch', () => assert.equal(G.classifyTwo([[150, 400], [250, 400]], [[152, 385], [248, 415]]), 'pinch'));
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

// the picture of a ground point, worked out here by hand: the camera looks at (v.x, v.z) from the distance v.d, tilted by v.p
function onScreen([x, y, z], v, { W, H, t2 }) {
  const X = x - v.x, Z = z - v.z, depth = v.d - y * Math.cos(v.p) - Z * Math.sin(v.p), k = H / 2 / (depth * t2);
  return [W / 2 + X * k, H / 2 - (y * Math.sin(v.p) - Z * Math.cos(v.p)) * k];
}
const ring = (w, h, n = 60, y = () => 0) => Array.from({ length: n }, (_, i) => { const a = (2 * Math.PI * i) / n, x = 4000 + (w / 2) * Math.cos(a), z = -2000 + (h / 2) * Math.sin(a); return [x, y(x, z), z]; });
const SCREENS = {
  phone: { W: 390, H: 844, off: { l: 0, r: 0, t: 66, b: 164 } }, 'phone, sheet lifted': { W: 390, H: 844, off: { l: 0, r: 0, t: 66, b: 498 } }, 'phone on its side': { W: 844, H: 390, off: { l: 80, r: 60, t: 62, b: 72 } },
  laptop: { W: 1366, H: 768, off: { l: 408, r: 64, t: 76, b: 110 } }, 'laptop with the chat': { W: 1366, H: 768, off: { l: 408, r: 408, t: 76, b: 110 } }
};
const CITIES = { 'a wide city': ring(36000, 20000), 'a tall city': ring(20000, 36000), 'a city in the mountains': ring(29000, 36000, 60, (x, z) => (z > 0 ? 3000 : 700)), 'a wedge, widest in the south': [[-15000, 0, 12000], [15000, 0, 12000], [0, 0, -12000]] };
for (const [sn, sc] of Object.entries(SCREENS)) test(`the whole outline of a city fits the clear part of the screen: ${sn}`, () => {
  for (const [cn, pts] of Object.entries(CITIES)) {
    const s = { ...sc, t2: Math.tan(Math.PI / 12) }, v = { ...G.fitOutline(pts, s, 0.8, 14), p: 0.8 }, q = pts.map(p => onScreen(p, v, s));
    const box = [Math.min(...q.map(p => p[0])), Math.min(...q.map(p => p[1])), Math.max(...q.map(p => p[0])), Math.max(...q.map(p => p[1]))], want = [s.off.l + 14, s.off.t + 14, s.W - s.off.r - 14, s.H - s.off.b - 14];
    assert.ok(box[0] >= want[0] - 1 && box[1] >= want[1] - 1 && box[2] <= want[2] + 1 && box[3] <= want[3] + 1, `${cn} is inside: ${box.map(Math.round)} of ${want}`);
    assert.ok(Math.max((box[2] - box[0]) / (want[2] - want[0]), (box[3] - box[1]) / (want[3] - want[1])) > 0.98, `${cn} is as large as it can be: ${box.map(Math.round)} of ${want}`);
    assert.ok(Math.abs(box[0] + box[2] - want[0] - want[2]) < 4 && Math.abs(box[1] + box[3] - want[1] - want[3]) < 4, `${cn} is in the middle: ${box.map(Math.round)} of ${want}`);
  }
});
test('the hull of an outline keeps its corners, drops the bays and holds every point', () => {
  const sq = [[0, 5, 0], [10, 6, 0], [10, 7, 10], [5, 1, 4], [0, 8, 10], [5, 2, 0], [0, 5, 0]], h = G.hull(sq);
  assert.deepEqual(h.map(p => p.join()).sort(), ['0,5,0', '0,8,10', '10,6,0', '10,7,10'], 'the corners, with their heights');
  let r = 7; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  const pts = Array.from({ length: 400 }, () => [rnd() * 9000 - 2000, 0, rnd() * rnd() * 7000]), H = G.hull(pts);
  assert.ok(H.length < 40, `${H.length} of 400`);
  for (const p of pts) for (let i = 0; i < H.length; i++) { const a = H[i], b = H[(i + 1) % H.length], s = (b[0] - a[0]) * (p[2] - a[2]) - (b[2] - a[2]) * (p[0] - a[0]); assert.ok(s >= -1e-6, 'a point outside'); }
  assert.equal(G.hull([[1, 0, 1], [2, 0, 2]]).length, 2, 'two points are kept');
});
