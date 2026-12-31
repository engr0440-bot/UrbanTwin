import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { load } from './load.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = p => readFileSync(new URL(p, ROOT), 'utf8');
const M = load(['brief.js', 'core.js', 'data.js'], ['S', 'CITIES', 'cityById', 'cn', 'dn', 'dl', 'decodeCity', 'forecastURLs'], { window: { THREE: {} } });
const inLang = (lang, fn) => { const was = M.S.lang; M.S.lang = lang; try { return fn(); } finally { M.S.lang = was; } };

test('the app has the centre of every oblast: the same list as the pipeline', () => {
  const want = [...read('pipeline/cities.py').matchAll(/'(\w+)': dict\(n=\('([^']+)', '([^']+)', '([^']+)'\), ob='(\d+)', lat=([\d.]+), lon=([\d.]+)/g)]
    .map(m => ({ id: m[1], n: [m[2], m[3], m[4]], ob: m[5], lat: +m[6], lon: +m[7] }));
  assert.equal(want.length, 20);
  assert.deepEqual(M.CITIES, want);
});
test('every city has its files, and the catalogue knows it', () => {
  const kz = JSON.parse(read('data/kz.json')), files = readdirSync(new URL('data/', ROOT)), dem = JSON.parse(read('data/dem.json'));
  assert.deepEqual(kz.cities.map(c => c.id + c.ob).sort(), M.CITIES.map(c => c.id + c.ob).sort());
  for (const c of M.CITIES) {
    for (const f of ['.json', '_names.json', '_dem.png', '_dem.webp']) assert.ok(files.includes(c.id + f), c.id + f);
    assert.ok(dem[c.id], c.id + ' in dem.json');
  }
});
test('a district takes its Kazakh name from the city file; an older file without it keeps the built-in names', () => {
  const rec = (...more) => [['meta', { u: 1, bbox: [0, 0, 10, 10] }], ['dist', 0, 'Северная промзона', 'North industrial zone', 'Северная промзона', [0, 0], {}, [[1, 3, 0, 0, 5, 0, 0, 5]], ...more]];
  const fresh = M.decodeCity(rec('Солтүстік аймақ')).dists[0], old = M.decodeCity(rec()).dists[0];
  assert.equal(inLang('kk', () => M.dl(fresh)), 'Солтүстік аймақ');
  assert.equal(inLang('kk', () => M.dl(old)), 'Солтүстік өнеркәсіп аймағы');
  assert.equal(inLang('ru', () => M.dl(fresh)), 'Северная промзона');
});
test('the calendar feeds are built for every city in three languages', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ut-feed-')), days = ['2026-12-31', '2027-01-01'];
  const w = M.CITIES.map((c, i) => ({ daily: { time: days, temperature_2m_max: [i, 1], temperature_2m_min: [-10, -11], precipitation_sum: [0, 0], wind_speed_10m_max: [3, 4], uv_index_max: [1, 1], weather_code: [3, 3] } }));
  const a = M.CITIES.map(() => ({ hourly: { time: ['2026-12-31T09:00'], pm2_5: [21] } }));
  writeFileSync(join(dir, 'fx.json'), JSON.stringify({ w, a }));
  execFileSync(process.execPath, [new URL('pipeline/daily_feed.mjs', ROOT).pathname], { env: { ...process.env, FEED_FIXTURE: join(dir, 'fx.json'), FEED_OUT: join(dir, 'feeds') }, stdio: 'pipe' });
  const got = readdirSync(join(dir, 'feeds'));
  assert.equal(got.length, 60);
  assert.match(readFileSync(join(dir, 'feeds', 'kyzylorda-kk.ics'), 'utf8'), /X-WR-CALNAME:UrbanTwin · Қызылорда/);
  assert.match(readFileSync(join(dir, 'feeds', 'semey-ru.ics'), 'utf8'), /SUMMARY:Семей: −10…3°/);
});
