import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from './load.mjs';

const read = f => readFileSync(new URL('../../data/' + f, import.meta.url), 'utf8');
const names = ['S', 'W0', 'MK', 'CITIES', 'LENS', 'deriveDistricts', 'boundsOf', 'comfort', 'decodeCity', 'KZ', 'decodeKZ', 'decodePlaces', 'homeOf', 'areaOf', 'areaKey', 'cityArea', 'kzIdx', 'similarTo', 'inCity', 'dl', 'setOpen', 'diagnose', 'rankMeasures', 'placeIn', 'lensHex', 'nameOf', 'whereOf', 'kindOf'];
// the open city is a variable of core.js; a helper beside the sources lets a test open one
const M = load(['brief.js', 'core.js', 'data.js', 'match.js', 'catalog.js', '../test/unit/open.js'], names, { window: { THREE: {} } });
const fresh = () => { M.setOpen(null); Object.assign(M.KZ, M.decodeKZ(JSON.parse(read('kz.json')))); M.decodePlaces(JSON.parse(read('places.json')), M.KZ); return M.KZ; };
const cityFile = id => {
  const recs = read(id + '.json').split('\n').filter(l => /^\["(meta|dist)"/.test(l)).map(l => JSON.parse(l.replace(/,$/, '')));
  return M.decodeCity(recs);
};

test('the catalogue shows the same figures as the open city, for every district of the country', () => {
  const kz = fresh();
  let n = 0;
  for (const c of M.CITIES) {
    const C = cityFile(c.id), ds = M.deriveDistricts(C.dists, null, C), B = M.boundsOf(ds), H = M.homeOf(c.id);
    assert.equal(H.ds.length, ds.length, c.id);
    ds.forEach((d, i) => {
      const a = H.ds[i];
      assert.equal(a.ru, d.ru);
      for (const k of M.MK) assert.ok(Math.abs(a[k] - d[k]) < 0.02, `${c.id} ${d.ru} ${k}: ${a[k]} ${d[k]}`);
      assert.ok(Math.abs(a.idx - M.comfort(d, M.S.w, B)) < 0.2, `${c.id} ${d.ru} idx`);
      assert.deepEqual(a.src, d.src);
      n++;
    });
  }
  assert.equal(n, 177);
});
test('every area has its own readable key, and the key finds it again', () => {
  const kz = fresh(), seen = new Set();
  for (const c of M.CITIES) {
    const H = kz.c[c.id];
    for (const a of [M.cityArea(c.id), ...H.ds, ...H.places]) {
      const k = M.areaKey(a);
      assert.match(k, /^[a-z]+(-[a-z0-9.]+)*$/, k);
      assert.ok(!M.LENS.some(l => k.endsWith('-' + l.k)), k);
      assert.ok(!seen.has(k), 'twice: ' + k); seen.add(k);
      const b = M.areaOf(k);
      assert.ok(b && b.kind === a.kind && b.city === a.city && b.ru === a.ru, k);
    }
  }
  assert.ok(seen.size > 1700, String(seen.size));
  assert.equal(M.areaOf('almaty-nowhere'), null);
  assert.equal(M.areaOf('atlantis'), null);
  assert.equal(M.areaOf(''), null);
});
test('a microdistrict has figures on its city’s scale and knows its district', () => {
  const kz = fresh(), H = kz.c.almaty, p = M.areaOf('almaty-mkr.samal-2');
  assert.ok(p, 'Самал-2');
  assert.equal(p.ru, 'Самал-2');
  assert.equal(p.kind, 'place');
  assert.equal(H.ds[p.di].ru, 'Медеуский район');
  for (const k of M.MK) assert.ok(isFinite(p[k]), k);
  assert.ok(p.idx >= 0 && p.idx <= 100);
  assert.equal(p.src.green, 'sat');
});
test('a city as a whole: the satellite’s means and shares weighted by land and by buildings', () => {
  const kz = fresh(), a = M.cityArea('almaty'), ds = kz.c.almaty.ds, A = ds.reduce((s, d) => s + d.area, 0);
  assert.equal(a.kind, 'city');
  assert.equal(a.lstAbs, kz.c.almaty.lst);
  assert.equal(a.green, kz.c.almaty.veg);
  assert.ok(Math.abs(a.dens - ds.reduce((s, d) => s + d.dens * d.area, 0) / A) < 1e-9);
  const W = ds.reduce((s, d) => s + d.dens * d.area, 0);
  assert.ok(Math.abs(a.transit - ds.reduce((s, d) => s + d.transit * d.dens * d.area, 0) / W) < 1e-9);
  assert.equal(a.m.nb, ds.reduce((s, d) => s + d.m.nb, 0));
});
test('the common index of the country: measured figures only, nothing without the satellite', () => {
  const kz = fresh(), all = M.CITIES.flatMap(c => kz.c[c.id].ds), withSat = all.filter(d => d.src.lst === 'sat' && d.src.green === 'sat');
  for (const d of all) { const v = M.kzIdx(d); if (withSat.includes(d)) assert.ok(v >= 0 && v <= 100, d.ru); else assert.equal(v, null, d.ru); }
  const a = withSat[0], v = M.kzIdx(a);
  assert.ok(M.kzIdx({ ...a, green: a.green + 15 }) > v, 'greener is better');
  assert.ok(M.kzIdx({ ...a, lstAbs: a.lstAbs + 4 }) < v, 'hotter is worse');
  assert.equal(M.kzIdx({ ...a, pm: a.pm + 10 }), v, 'the modelled air does not count between cities');
});
test('similar districts: from other cities, the nearest first', () => {
  const kz = fresh(), a = kz.c.almaty.ds.find(d => d.label === 'Алмалинский'), s = M.similarTo(a, 4);
  assert.equal(s.length, 4);
  assert.ok(s.every(x => x.a.city !== 'almaty' && x.a.kind === 'dist'));
  assert.ok(s.every((x, i) => !i || x.d >= s[i - 1].d));
  assert.equal(new Set(s.map(x => x.a.city + x.a.i)).size, 4);
});
test('the open city’s own figures win over the catalogue; zones the owner drew do not hide the real districts', () => {
  const kz = fresh(), C = cityFile('oskemen'), ds = M.deriveDistricts(C.dists, { rows: [{ name: 'Центр', pm: 99 }] }, C);
  M.setOpen({ id: 'oskemen', C, ds, zones: true, custom: false, bounds: M.boundsOf(ds) });
  const c = M.areaOf('oskemen-centre');
  assert.equal(c.pm, 99);
  assert.equal(M.homeOf('oskemen').ds, ds);
  M.setOpen({ id: 'oskemen', C, ds: [{ i: 0, ru: 'Мой участок', en: '', label: 'Мой участок', m: {} }], custom: true, bounds: {} });
  assert.equal(M.areaOf('oskemen-moy-uchastok').ru, 'Мой участок');
  assert.equal(M.areaOf('oskemen-centre').ru, 'Центр');
  assert.equal(M.homeOf('oskemen'), kz.c.oskemen);
  M.setOpen(null);
});
test('the index in the catalogue follows the weights the person set', () => {
  const kz = fresh(), a = kz.c.almaty.ds[0], v = M.inCity(a).idx;
  M.S.w = { pm: 0, green: 0, lst: 0, transit: 1, dens: 0 };
  const u = M.inCity(M.areaOf(M.areaKey(a))).idx;
  M.S.w = { ...M.W0 };
  assert.notEqual(u, v);
  assert.equal(M.inCity(M.areaOf(M.areaKey(a))).idx, v);
});
test('problems and measures are found for any area of the country, whatever city is open', () => {
  fresh();
  const C = cityFile('almaty'), ds = M.deriveDistricts(C.dists, null, C), A = { id: 'almaty', C, ds, bounds: M.boundsOf(ds) };
  M.setOpen(A);
  ds.forEach(d => { d.idx = M.comfort(d); });
  const seen = ds.map(d => ({ p: M.diagnose(d).map(x => x.k + x.s), m: M.rankMeasures(d.i).map(x => [x.m.id, x.g]), c: M.lensHex('green', d) }));
  M.setOpen({ id: 'oskemen', ds: M.KZ.c.oskemen.ds, bounds: M.KZ.c.oskemen.bounds });
  M.homeOf('almaty').ds.forEach((d, i) => {
    assert.deepEqual(M.diagnose(d).map(x => x.k + x.s), seen[i].p, d.ru);
    M.rankMeasures(d).forEach((x, n) => { assert.equal(x.m.id, seen[i].m[n][0]); assert.ok(Math.abs(x.g - seen[i].m[n][1]) < 0.3, `${d.ru} ${x.m.id} ${x.g} ${seen[i].m[n][1]}`); });
  });
  const p = M.areaOf('almaty-mkr.samal-2');
  assert.ok(Array.isArray(M.diagnose(p)));
  assert.equal(M.rankMeasures(p).length, 4);
  M.setOpen(null);
});
test('names of areas in three languages: what it is and where', () => {
  fresh();
  const d = M.areaOf('almaty-medeuskiy'), z = M.areaOf('karaganda-centre'), p = M.areaOf('almaty-mkr.orbita-3'), c = M.areaOf('semey'), row = a => [M.nameOf(a), M.kindOf(a), M.whereOf(a)];
  M.S.lang = 'ru';
  assert.deepEqual(row(d), ['Медеуский район', 'район', 'Алматы']);
  assert.deepEqual(row(z), ['Центр', 'район', 'Караганда']);
  assert.deepEqual(row(p), ['Орбита-3', 'микрорайон', 'Алматы, Бостандыкский район']);
  assert.deepEqual(row(c), ['Семей', 'город', 'область Абай']);
  M.S.lang = 'kk';
  assert.deepEqual(row(d), ['Медеу ауданы', 'аудан', 'Алматы']);
  assert.deepEqual(row(c), ['Семей', 'қала', 'Абай облысы']);
  M.S.lang = 'en';
  assert.deepEqual(row(p), ['Orbita-3', 'neighbourhood', 'Almaty, Bostandıq District']);
  assert.deepEqual(row(c), ['Semey', 'city', 'Abai Region']);
  M.S.lang = 'ru';
  assert.deepEqual(row(M.areaOf('almaty')), ['Алматы', 'город', 'город республиканского значения']);
});
