import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const L = load(['lod.js'], ['LOD', 'mppAt', 'switchDist', 'prefixCount', 'boxDist', 'bldSize', 'flatLevel', 'fadeRange']);

test('LOD constants from the spec', () => {
  assert.equal(L.LOD.CHUNK, 1500); assert.equal(L.LOD.BLOCK, 4); assert.equal(L.LOD.FAR_THR, 20); assert.equal(L.LOD.MINOR_MPP, 6);
  assert.deepEqual({ ...L.LOD.K }, { high: 1.2, mid: 1.5, low: 2.5 });
});
test('mppAt: 60 km, fov 30°, 1477 px', () => assert.ok(Math.abs(L.mppAt(60000, Math.PI / 6, 1477) - 21.77) < 0.05));
test('switchDist inverts mppAt', () => assert.ok(Math.abs(L.switchDist(L.mppAt(9000, 0.5, 1266), 0.5, 1266) - 9000) < 1e-6));
test('prefixCount on a descending array', () => {
  const s = Float32Array.from([50, 30, 30, 12, 4]);
  assert.equal(L.prefixCount(s, 31), 1); assert.equal(L.prefixCount(s, 30), 3); assert.equal(L.prefixCount(s, 1), 5); assert.equal(L.prefixCount(s, 99), 0);
  assert.equal(L.prefixCount(new Float32Array(0), 5), 0);
});
test('boxDist: 0 inside, euclidean outside', () => {
  const bb = [0, 0, 0, 10, 10, 10];
  assert.equal(L.boxDist(5, 5, 5, bb), 0); assert.equal(L.boxDist(13, 14, 5, bb), 5);
});
test('bldSize = max(√area, h)', () => { assert.equal(L.bldSize(1600, 12), 40); assert.equal(L.bldSize(100, 60), 60); });
// rule: mpp ≥ max(MINOR_MPP, drapeMpp) → 0; else mpp ≥ drapeMpp → 1; else satLens ? 2 : 3
test('flatLevel when the ground texture is coarser than minor roads (drapeMpp 8 > 6)', () => {
  assert.equal(L.flatLevel(9, 8, false), 0); assert.equal(L.flatLevel(7, 8, false), 3); assert.equal(L.flatLevel(6.5, 8, false), 3);
  assert.equal(L.flatLevel(5, 8, false), 3); assert.equal(L.flatLevel(5, 8, true), 2);
});
test('flatLevel when the ground texture is finer (drapeMpp 4 < 6)', () => {
  assert.equal(L.flatLevel(7, 4, false), 0); assert.equal(L.flatLevel(5, 4, false), 1); assert.equal(L.flatLevel(5, 4, true), 1);
  assert.equal(L.flatLevel(3, 4, false), 3); assert.equal(L.flatLevel(3, 4, true), 2);
});
test('fadeRange', () => assert.deepEqual(L.fadeRange(1000), [600, 900]));
