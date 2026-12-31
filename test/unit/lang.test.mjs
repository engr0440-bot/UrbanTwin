import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { load } from './load.mjs';

const M = load(['core.js'], ['S', 'L', 'nf', 'cn', 'dn', 'dl', 'cityById', 'windName', 'LANGS', 'browserLang', 'KK_D', 'loc'], { window: { THREE: {} } });
const SRC = new URL('../../src/', import.meta.url);
const inLang = (lang, fn) => { const was = M.S.lang; M.S.lang = lang; try { return fn(); } finally { M.S.lang = was; } };

// the arguments of a call whose '(' ends at index i, as source text, or null if the call is not closed
function argsAt(s, i) {
  const out = [];
  let start = i, depth = 0;
  const str = (j, q) => { j++; while (j < s.length && s[j] !== q) { if (s[j] === '\\') j++; j++; } return j + 1; };
  const tpl = j => {
    j++;
    while (j < s.length && s[j] !== '`') {
      if (s[j] === '\\') { j += 2; continue; }
      if (s[j] === '$' && s[j + 1] === '{') { j = expr(j + 2); continue; }
      j++;
    }
    return j + 1;
  };
  const expr = j => {
    let d = 0;
    while (j < s.length) {
      const c = s[j];
      if (c === "'" || c === '"') { j = str(j, c); continue; }
      if (c === '`') { j = tpl(j); continue; }
      if (c === '{') d++;
      else if (c === '}') { if (!d) return j + 1; d--; }
      j++;
    }
    return j;
  };
  while (i < s.length) {
    const c = s[i];
    if (c === "'" || c === '"') { i = str(i, c); continue; }
    if (c === '`') { i = tpl(i); continue; }
    if (c === '(' || c === '[' || c === '{') depth++;
    else if (c === ')' || c === ']' || c === '}') {
      if (!depth) { out.push(s.slice(start, i).trim()); return out; }
      depth--;
    } else if (c === ',' && !depth) { out.push(s.slice(start, i).trim()); start = i + 1; }
    i++;
  }
  return null;
}

test('L picks the Kazakh text in Kazakh', () => {
  assert.equal(inLang('kk', () => M.L('а', 'b', 'ә')), 'ә');
  assert.equal(inLang('ru', () => M.L('а', 'b', 'ә')), 'а');
  assert.equal(inLang('en', () => M.L('а', 'b', 'ә')), 'b');
});

test('every interface text has a Kazakh version', () => {
  const missing = [];
  let n = 0;
  for (const f of readdirSync(SRC).filter(f => f.endsWith('.js') && f !== 'intro.js')) {
    const s = readFileSync(new URL(f, SRC), 'utf8'), re = /(^|[^\w$.])L\(/g;
    let m;
    while ((m = re.exec(s))) {
      const a = argsAt(s, m.index + m[0].length);
      n++;
      if (!a || a.length !== 3 || !a[2]) missing.push(`${f}:${s.slice(0, m.index).split('\n').length} ${(a && a[0] || '').slice(0, 50)}`);
    }
  }
  assert.ok(n > 350, `found ${n} texts`);
  assert.deepEqual(missing, [], `${missing.length} texts without Kazakh`);
});

test('three languages in the menu, Kazakh first', () => {
  assert.deepEqual(M.LANGS.map(l => [l.k, l.n, l.s]), [['kk', 'Қазақша', 'KZ'], ['ru', 'Русский', 'RU'], ['en', 'English', 'EN']]);
});

test('a browser set to Kazakh starts in Kazakh', () => {
  assert.equal(M.browserLang(['kk-KZ', 'ru-RU']), 'kk');
  assert.equal(M.browserLang(['ru-RU', 'kk']), 'kk');
  assert.equal(M.browserLang(['ru-RU', 'en-US']), null);
  assert.equal(M.browserLang(undefined), null);
});

test('Kazakh city names', () => {
  const want = { astana: 'Астана', almaty: 'Алматы', shymkent: 'Шымкент', karaganda: 'Қарағанды', aktobe: 'Ақтөбе', atyrau: 'Атырау', oskemen: 'Өскемен' };
  for (const [id, n] of Object.entries(want)) assert.equal(inLang('kk', () => M.cn(M.cityById(id))), n, id);
  assert.equal(inLang('ru', () => M.cn(M.cityById('oskemen'))), 'Усть-Каменогорск');
});

test('every district has a Kazakh name, in the city files and in the catalogue', () => {
  const miss = [], names = {};
  for (const f of readdirSync(new URL('../../data/', import.meta.url)).filter(f => /^[a-z]+\.json$/.test(f) && !['sat.json', 'dem.json', 'kz.json', 'places.json'].includes(f))) {
    const recs = JSON.parse(readFileSync(new URL('../../data/' + f, import.meta.url), 'utf8')).filter(r => r[0] === 'dist');
    for (const r of recs) if (!r[8]) miss.push(f + ' ' + r[2]);
    names[f.slice(0, -5)] = recs.map(r => r[2] + '|' + r[8]).sort();
  }
  assert.equal(Object.keys(names).length, 20);
  assert.deepEqual(miss, []);
  const kz = JSON.parse(readFileSync(new URL('../../data/kz.json', import.meta.url), 'utf8'));
  for (const c of kz.cities) assert.deepEqual(c.ds.map(d => d[0] + '|' + d[2]).sort(), names[c.id], c.id);
});

test('Kazakh district names: short and full', () => {
  const d = (ru, label, en = '') => ({ ru, label, en });
  inLang('kk', () => {
    assert.equal(M.dl(d('район Есиль', 'Есиль')), 'Есіл');
    assert.equal(M.dn(d('район Есиль', 'Есиль')), 'Есіл ауданы');
    assert.equal(M.dn(d('Ауэзовский район', 'Ауэзовский')), 'Әуезов ауданы');
    assert.equal(M.dl(d('Левый берег', 'Левый берег')), 'Сол жағалау');
    assert.equal(M.dn(d('Центр', 'Центр')), 'Орталық');
    // the owner's own zones keep their names
    assert.equal(M.dl(d('Мой участок', 'Мой участок')), 'Мой участок');
  });
});

test('numbers and time in the Kazakh format', () => {
  inLang('kk', () => {
    assert.match(M.nf(1234.5, 1), /^1\s234,5$/);
    assert.equal(M.nf(-2.5, 1), '−2,5');
    assert.equal(M.loc(), 'ru-RU', 'Kazakhstan formats numbers and dates as ru-RU; browsers lack kk-KZ number data');
  });
  assert.equal(inLang('en', () => M.loc()), 'en-GB');
});

test('wind directions in Kazakh', () => {
  inLang('kk', () => {
    assert.equal(M.windName(0), 'С');
    assert.equal(M.windName(90), 'Ш');
    assert.equal(M.windName(180), 'О');
    assert.equal(M.windName(225), 'ОБ');
  });
  assert.equal(inLang('ru', () => M.windName(90)), 'В');
});
