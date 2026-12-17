import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import earcut from 'earcut';
import { load } from './load.mjs';

const M = load(['core.js', 'lod.js', 'chunks.js'], ['polyChunk', 'boxChunk', 'farPolys', 'flatChunks', 'farFlat'],
  { window: { THREE: { ...THREE, earcut } }, hT: () => 0, PAL_N: 64 });
const C = { meta: { u: 0.5, tile: 1500 } };
// one building: height (dm), min height, 1 ring of 4 points: start x, z then deltas — units of u = 0.5 m
const sq = (x, z, s, h) => [h * 10, 0, 1, 4, x, z, s, 0, 0, s, -s, 0];
const boxes = [0, 0, 16, 16, 0, 60, 200, 200, 60, 20, 0, 300];   // 8×8 m h 6 m; 30×10 m h 30 m

test('polyChunk sorts buildings by size and accumulates their index counts', () => {
  const r = M.polyChunk([{ tx: 0, tz: 0, a: [...sq(0, 0, 20, 6), ...sq(100, 100, 80, 12)] }], 0, 0, C, null);
  assert.deepEqual([...r.sz], [40, 10]);
  assert.deepEqual([...r.cum], [0, 30, 60]);
  assert.equal(r.geo.index.count, 60);
});
test('polyChunk draws the largest building first', () => {
  const r = M.polyChunk([{ tx: 0, tz: 0, a: [...sq(0, 0, 20, 6), ...sq(100, 100, 80, 12)] }], 0, 0, C, null);
  const p = r.geo.attributes.position, first = r.geo.index.array[0];
  assert.ok(p.getX(first) >= 100 && p.getZ(first) >= 100, 'first indices belong to the 40 m building');
});
test('polyChunk bounding box in metres', () => {
  const r = M.polyChunk([{ tx: 1, tz: 2, a: sq(100, 100, 80, 12) }], 1, 2, C, null);
  assert.deepEqual([...r.bb].map(v => Math.round(v)), [1550, 0, 3050, 1590, 12, 3090]);
});
test('polyChunk returns null for an empty list', () => assert.equal(M.polyChunk([{ tx: 0, tz: 0, a: [] }], 0, 0, C, null), null));
test('boxChunk sorts instances by size', () => {
  const r = M.boxChunk([{ tx: 0, tz: 0, a: boxes }], C, null);
  assert.deepEqual([...r.sz].map(Math.round), [30, 8]);
  assert.equal(r.geo.instanceCount, 2);
  assert.equal(r.geo.attributes.iP.array[3], 30, 'tallest box is instance 0');
});
test('farPolys keeps only buildings of at least 20 m, boxes as prisms', () => {
  const r = M.farPolys([{ tx: 0, tz: 0, a: [...sq(0, 0, 20, 6), ...sq(100, 100, 80, 12)] }], [{ tx: 0, tz: 0, a: boxes }], 0, 0, C, null);
  assert.deepEqual([...r.sz].map(Math.round), [40, 30]);
  assert.deepEqual([...r.cum], [0, 30, 60]);
});

// ---------------- flat layers ----------------
const ring = (x, z, s) => Float32Array.from([x, z, x + s, z, x + s, z + s, x, z + s]);
const Csyn = { meta: { u: 0.5, tile: 1500 }, rails: [], rivers: [],
  roads: [{ c: 1, p: Float32Array.from([100, 50, 3100, 50]) }, { c: 4, p: Float32Array.from([200, 300, 400, 300]) }],
  water: [[ring(300, 300, 50)]], green: { park: [[ring(500, 500, 100)]], wood: [], grass: [] } };
test('flatChunks: one geometry per chunk the lines and polygons touch', () => {
  assert.deepEqual([...M.flatChunks(Csyn).keys()].sort(), ['0,0', '1,0', '2,0']);
});
test('flatChunks: level index counts are cumulative', () => {
  for (const [, c] of M.flatChunks(Csyn)) for (let i = 1; i < 4; i++) assert.ok(c.lv[i] >= c.lv[i - 1]);
});
test('flatChunks: every road piece of at most 60 m lands in exactly one chunk', () => {
  const quads = [...M.flatChunks(Csyn).values()].reduce((s, c) => s + c.lv[1], 0) / 6;
  assert.equal(quads, 50 + 4);
});
test('flatChunks: water (level 2) comes before greenery (level 3)', () => {
  const c0 = M.flatChunks(Csyn).get('0,0');
  assert.ok(c0.lv[1] > c0.lv[0], 'minor road is level 1');
  assert.ok(c0.lv[2] > c0.lv[1] && c0.lv[3] > c0.lv[2]);
});
test('flatChunks: class ids in ex.z — major road 10, minor road 13, water 3, park 1', () => {
  const g = M.flatChunks(Csyn).get('0,0').geo, ex = g.attributes.ex.array, cls = new Set();
  for (let i = 2; i < ex.length; i += 4) cls.add(ex[i]);
  assert.deepEqual([...cls].sort((a, b) => a - b), [1, 3, 10, 13]);
});
test('farFlat keeps only level 0 of the chunks', () => {
  const r = M.farFlat([...M.flatChunks(Csyn).values()]);
  assert.equal(r.n, 50 * 6);
});
