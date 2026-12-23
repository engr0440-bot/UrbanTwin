import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

// The animation ticker of the engine on a virtual clock: callbacks may start and stop other animations.
function rig() {
  class V { normalize() { return this; } }
  const THREE = new Proxy({}, { get: () => V }), window = { THREE, addEventListener() {}, __UT_MANUAL: true };
  const m = load(['core.js', 'gesture.js', 'controls.js', 'engine.js'], ['E', 'anim', 'tickAnims'], { window, document: { addEventListener() {} }, matchMedia: () => ({ matches: false }) });
  return { ...m, to: t => { m.E.vt = t; m.tickAnims(t); } };
}
test('an animation started when another one ends runs to its end', () => {
  const r = rig(), seen = [];
  r.anim(100, () => {}, () => r.anim(100, t => seen.push(t), () => seen.push('end')));
  r.to(100); r.to(150); r.to(200);
  assert.equal(seen.at(-1), 'end', `the second one: ${seen}`);
  assert.equal(r.E.anims.length, 0);
});
test('an animation started while another one runs is not lost', () => {
  const r = rig(); let n = 0, begun = false;
  r.anim(100, () => { if (!begun) { begun = true; r.anim(50, () => { n++; }); } });
  r.to(10); r.to(20); r.to(30);
  assert.ok(n >= 2, `drawn ${n} times`);
});
test('an animation stopped by another one stays stopped', () => {
  const r = rig(); let n = 0;
  const stop = a => { r.E.anims = r.E.anims.filter(x => x !== a); };
  let b = null;
  r.anim(100, () => { if (b) { stop(b); b = null; } });
  b = r.anim(100, () => { n++; });
  r.to(10); r.to(20); r.to(30);
  assert.equal(n, 0, `it still ran ${n} times`);
});
