import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const Sx = load(['core.js', 'search.js'], ['searchNorm', 'buildIndex', 'query'], { window: {} });

test('searchNorm drops street words, punctuation, case and ё', () => {
  assert.equal(Sx.searchNorm('Проспект  Абая'), 'абая');
  assert.equal(Sx.searchNorm('ул. Тёплая'), 'теплая');
  assert.equal(Sx.searchNorm('Абай даңғылы'), 'абай');
  assert.equal(Sx.searchNorm('мкр. «Самал-2»'), 'самал 2');
});
const idx = Sx.buildIndex([{ i: 0, ru: 'Алмалинский район', label: 'Алмалинский' }],
  { streets: [['проспект Абая', 'Abay Avenue', 'Абай даңғылы', [0, 0, 10, 10], [[0, 0, 10, 10]]], ['улица Бабаева', '', '', [0, 0, 1, 1], [[0, 0, 1, 1]]]] });
test('a word that starts with the query comes before a word that only contains it', () => assert.equal(Sx.query(idx, 'аба')[0].name, 'проспект Абая'));
test('districts come before streets', () => assert.equal(Sx.query(idx, 'ал')[0].t, 'd'));
test('a Latin query finds a Cyrillic name', () => assert.equal(Sx.query(idx, 'abaya')[0].name, 'проспект Абая'));
test('the Kazakh name is searchable', () => assert.equal(Sx.query(idx, 'абай')[0].name, 'проспект Абая'));
test('case and ё do not matter', () => assert.equal(Sx.query(idx, 'БАБАЕВ')[0].name, 'улица Бабаева'));
test('no match → empty list', () => assert.deepEqual(Sx.query(idx, 'жщ'), []));
test('at most n results', () => assert.ok(Sx.query(idx, 'а', 1).length <= 1));
test('among equal matches the longer street comes first', () => {
  const ix = Sx.buildIndex([], { streets: [['улица Абая', '', '', [0, 0, 100, 0], [[0, 0, 100, 0]]], ['проспект Абая', '', '', [0, 0, 9000, 0], [[0, 0, 9000, 0]]]] });
  assert.equal(Sx.query(ix, 'абая')[0].name, 'проспект Абая');
});
