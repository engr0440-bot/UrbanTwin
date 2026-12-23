import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const { labelSpots, layLabels } = load(['core.js', 'labels.js'], ['labelSpots', 'layLabels'], { window: {}, document: { addEventListener() {} }, matchMedia: () => ({ matches: false }) });

// ---- places inside a district where its label may stand ----
const box = [0, 0, 1000, 1000], dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const SHAPES = {
  'a square': (x, z) => x > 0 && x < 1000 && z > 0 && z < 1000,
  'an L, whose middle lies outside': (x, z) => x > 0 && z > 0 && x < 1000 && z < 1000 && (x < 250 || z > 750),
  'a ring': (x, z) => { const r = Math.hypot(x - 500, z - 500); return r < 500 && r > 250; },
  'a thin strip': (x, z) => x > 0 && x < 1000 && z > 460 && z < 540
};
for (const [name, inside] of Object.entries(SHAPES)) test(`label places: ${name}`, () => {
  const s = labelSpots(inside, box, [500, 500]);
  assert.ok(s.length >= 5, `${s.length} places`);
  assert.ok(s.every(p => inside(p[0], p[1])), 'all inside: ' + JSON.stringify(s));
  for (let i = 0; i < s.length; i++) for (let k = i + 1; k < s.length; k++) assert.ok(dist(s[i], s[k]) > 50, `apart: ${s[i]} ${s[k]}`);
  if (inside(500, 500)) assert.deepEqual([...s[0]], [500, 500], 'the middle comes first');
  assert.ok(Math.max(...s.map(p => dist(p, s[0]))) > 300, 'they reach far into the district');
});
test('label places: a district whose middle lies on its own small island is named on its main part', () => {
  const inside = (x, z) => (x > 0 && x < 600 && z > 0 && z < 1000) || (x > 760 && x < 940 && z > 410 && z < 590);
  const s = labelSpots(inside, [0, 0, 1000, 1000], [850, 500]);
  assert.ok(s[0][0] < 600 && Math.abs(s[0][1] - 500) < 250, `first place ${s[0]}`);
});
test('label places: a district too small for the raster still has one', () => {
  assert.deepEqual(labelSpots(() => false, box, [500, 500]).map(p => [...p]), [[500, 500]]);
});

// ---- laying the labels out on the screen ----
// how: 'rest' (the map stands still), 'slow' (it circles by itself), 'move' (a person moves it)
const AREA = [0, 0, 400, 600];
const lab = (at, o = {}) => ({ at, w: 120, h: 28, sw: 40, k: -1, sm: false, t: -1e9, ...o });
const hit = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
test('two labels too close to each other: one goes to another place in its district', () => {
  const a = lab([[200, 300]]), b = lab([[210, 305], [210, 380]]);
  layLabels([a, b], [], AREA, 0, 'rest');
  assert.deepEqual([a.k, a.sm, b.k, b.sm], [0, false, 1, false]);
  assert.ok(!hit(a.box, b.box));
});
test('no room for the name: the value alone is shown', () => {
  const a = lab([[200, 300]]), b = lab([[290, 300]]);
  layLabels([a, b], [], AREA, 0, 'rest');
  assert.deepEqual([b.k, b.sm], [0, true]);
  assert.ok(!hit(a.box, b.box) && Math.abs(b.box[2] - b.box[0] - 40) < 1, 'as wide as the value');
});
test('no room at all: hidden', () => {
  const a = lab([[200, 300]]), b = lab([[200, 300], null]);
  layLabels([a, b], [], AREA, 0, 'rest');
  assert.deepEqual([b.k, b.box], [-1, null]);
});
test('labels keep off the buttons and inside the clear map', () => {
  const btn = [340, 200, 390, 500], a = lab([[330, 300], [200, 300]]), b = lab([[20, 100], [100, 100]]);
  layLabels([a, b], [btn], AREA, 0, 'rest');
  assert.deepEqual([a.k, b.k], [1, 1]);
});
test('a label that fits stays where it is, whatever else is free', () => {
  const a = lab([[200, 300], [200, 400]], { k: 1 });
  for (const how of ['rest', 'slow', 'move']) { layLabels([a], [], AREA, 5000, how); assert.equal(a.k, 1, how); }
});
test('every district keeps at least its value: a name is given up before a district is left out', () => {
  // three in a row: names left and right would leave no room for the one between them
  const a = lab([[130, 300]]), b = lab([[205, 300]]), c = lab([[280, 300]]);
  layLabels([a, c, b], [], AREA, 0, 'rest');
  assert.ok([a, b, c].every(l => l.box), `all are seen: ${[a, b, c].map(l => l.k)}`);
});
test('the chosen district always has its name', () => {
  const a = lab([[200, 300]]), b = lab([[260, 300]], { on: true });
  layLabels([a, b], [], AREA, 0, 'rest');
  assert.deepEqual([b.k, b.sm], [0, false]);
});
test('with a district chosen its neighbours are shown by name or not at all', () => {
  const on = lab([[200, 300]], { on: true }), b = lab([[290, 300]]), c = lab([[60, 500]]), d = lab([[380, 100]], { k: 0, sm: true });
  layLabels([on, b, c, d], [], AREA, 0, 'rest'); layLabels([on, b, c, d], [], AREA, 300, 'rest');
  assert.deepEqual([on.sm, b.k, c.k, c.sm, d.k], [false, -1, 0, false, -1]);
  assert.equal(layLabels([on, b, c, d], [], AREA, 5000, 'rest'), false, 'nothing is left to do');
});
test('a name that no longer fits turns into its value on the spot, without going away', () => {
  const a = lab([[200, 300]], { k: 0 }), b = lab([[290, 300], [290, 400]], { k: 0 });
  layLabels([a, b], [], AREA, 1000, 'move');
  assert.deepEqual([b.k, b.sm, !!b.box], [0, true, true]);
});
test('a label pushed out of its place fades first and then comes up elsewhere', () => {
  const a = lab([[200, 395]], { k: 0 }), b = lab([[200, 400], [200, 500]], { k: 0 });
  assert.equal(layLabels([a, b], [], AREA, 1000, 'move'), true, 'asks to be called again');
  assert.deepEqual([a.k, b.k, b.box], [0, -1, null], 'gone for now');
  layLabels([a, b], [], AREA, 1100, 'move'); assert.equal(b.k, -1, 'still fading');
  layLabels([a, b], [], AREA, 1200, 'move'); assert.equal(b.k, 1, 'back at its other place');
});
test('while the map moves, a label keeps a place it only just fits but takes a new one only with room to spare', () => {
  const near = d => [lab([[200, 300]], { k: 0 }), lab([[200, 300 + 28 + d]])];
  let [a, b] = near(6); layLabels([a, b], [], AREA, 1000, 'move'); assert.equal(b.k, -1, '6 px: not enough to come up while moving');
  layLabels([a, b], [], AREA, 5000, 'rest'); assert.equal(b.k, 0, 'enough at rest');
  [a, b] = near(20); layLabels([a, b], [], AREA, 1000, 'move'); assert.equal(b.k, 0);
  b.at = [[200, 329]]; layLabels([a, b], [], AREA, 1033, 'move'); assert.deepEqual([b.k, b.sm], [0, false], 'keeps it down to 1 px');
});
test('a value gets its name back at rest, and on the slow circle only after a while', () => {
  const one = (now, how) => { const a = lab([[200, 300]], { k: 0, sm: true, t: 0 }); return [layLabels([a], [], AREA, now, how), a.sm]; };
  assert.deepEqual(one(9000, 'move'), [true, true], 'not in the middle of a movement');
  assert.deepEqual(one(900, 'rest'), [true, true], 'too soon after the last change');
  assert.deepEqual(one(3000, 'rest'), [false, false]);
  assert.deepEqual(one(2000, 'slow')[1], true); assert.deepEqual(one(3000, 'slow')[1], false);
});
test('on the slow circle a value leaves for a place with room for its name only after a long time', () => {
  const go = now => { const a = lab([[200, 300]], { k: 0 }), b = lab([[290, 300], [290, 500]], { k: 0, sm: true, t: 0 }); layLabels([a, b], [], AREA, now, 'slow'); return b; };
  assert.equal(go(5000).k, 0);
  const b = go(9000); assert.equal(b.k, -1, 'it fades first');
  layLabels([lab([[200, 300]], { k: 0 }), b], [], AREA, 9200, 'slow');
  assert.deepEqual([b.k, b.sm], [1, false]);
});
test('nothing to improve at rest: no more calls', () => {
  const a = lab([[200, 300]]), b = lab([[290, 300]]), c = lab([null]);
  layLabels([a, b, c], [], AREA, 0, 'rest');
  assert.equal(layLabels([a, b, c], [], AREA, 5000, 'rest'), false);
});
test('once at rest the labels are laid out anew if that shows more, each one fading to its new place', () => {
  // b stands in the middle of a's only place
  const a = lab([[200, 300]], { t: 0 }), b = lab([[200, 310], [200, 400]], { k: 0, t: 0 });
  layLabels([a, b], [], AREA, 5000, 'move');
  assert.deepEqual([a.k, b.k], [-1, 0], 'while the map moves b stays');
  assert.equal(layLabels([a, b], [], AREA, 5300, 'rest'), true);
  layLabels([a, b], [], AREA, 5600, 'rest');
  assert.deepEqual([a.k, a.sm, b.k, b.sm], [0, false, 1, false], 'both are named');
  assert.equal(layLabels([a, b], [], AREA, 9000, 'rest'), false, 'and then it is quiet');
});
test('a label over the person\'s own mark stands above it', () => {
  const me = [188, 288, 212, 312], a = lab([[200, 300]]);
  layLabels([a], [], AREA, 0, 'rest', me);
  assert.ok(a.box[3] <= 288 - 4 && a.box[3] > 270, `${a.box}`);
});
test('whatever the city and the movement: no overlaps, nothing past the edge, no jumps, and it comes to rest', () => {
  let r = 11; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  for (let run = 0; run < 150; run++) {
    const n = 3 + Math.floor(rnd() * 7), btn = [340, 380, 390, 560], base = [], how = run % 2 ? 'move' : 'slow';
    const list = Array.from({ length: n }, () => { const c = [rnd() * 400, rnd() * 600], R = 30 + rnd() * 120; base.push(Array.from({ length: 1 + Math.floor(rnd() * 9) }, (_, k) => (k ? [c[0] + (rnd() - 0.5) * R * 2, c[1] + (rnd() - 0.5) * R * 2] : c))); return lab([], { w: 70 + rnd() * 70 }); });
    let now = 0, dx = 0, dy = 0, again = true;
    const step = how => {
      list.forEach((l, i) => { l.was = l.box ? l.k : -1; l.at = base[i].map(p => [p[0] + dx, p[1] + dy]); });
      again = layLabels(list, [btn], AREA, now, how);
      const seen = list.filter(l => l.box);
      for (const l of seen) {
        assert.ok(l.was < 0 || l.was === l.k, `run ${run}: jumped from place ${l.was} to ${l.k}`);
        assert.ok(l.box[0] >= 0 && l.box[1] >= 0 && l.box[2] <= 400 && l.box[3] <= 600 && !hit(l.box, btn), `run ${run}: inside ${l.box}`);
        for (const m of seen) assert.ok(l === m || !hit(l.box, m.box), `run ${run}: ${l.box} over ${m.box}`);
      }
    };
    step('rest');
    for (let k = 0; k < 40; k++) { now += 16; dx += (rnd() - 0.4) * 9; dy += (rnd() - 0.5) * 9; step(how); }
    now += 300; let calls = 0;
    do { step('rest'); now += 200; calls++; } while (again && calls < 60);
    assert.ok(!again, `run ${run}: quiet after ${calls * 0.2} s`);
    assert.ok(calls <= 20, `run ${run}: settled in ${(calls * 0.2).toFixed(1)} s`);
  }
});
