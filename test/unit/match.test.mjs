import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from './load.mjs';

const read = f => JSON.parse(readFileSync(new URL('../../data/' + f, import.meta.url), 'utf8'));
const M = load(['brief.js', 'core.js', 'data.js', 'catalog.js', 'match.js', '../test/unit/open.js'],
  ['S', 'CITIES', 'KZ', 'decodeKZ', 'decodePlaces', 'areaKey', 'areaOf', 'skel', 'stemOf', 'editDist', 'findAreas', 'suggest', 'buildStreets', 'setOpen', 'homeOf'], { window: { THREE: {} } });
Object.assign(M.KZ, M.decodeKZ(read('kz.json')));
M.decodePlaces(read('places.json'), M.KZ);
// the open city is a catalogue city here: only its districts and its id matter for names
const open = id => { M.setOpen(null); const H = M.KZ.c[id]; M.setOpen({ id, ds: H.ds, bounds: H.bounds, base: H.base, places: [] }); };
const find = (t, city = 'oskemen') => { open(city); return M.findAreas(t).map(h => M.areaKey(h.a)); };
const first = (q, city = 'oskemen', o = {}) => { open(city); const r = M.suggest(q, o); return r[0] ? M.areaKey(r[0].a) : null; };

test('one skeleton for Russian, Kazakh and Latin spelling', () => {
  for (const same of [['Жетысу', 'Жетісу', 'Zhetysu', 'Jetisu', 'Jetısu'], ['Есиль', 'Есіл', 'Esil', 'Yesil'], ['Байқоңыр', 'Baiqoñyr', 'Baykonyr'], ['Шанырак', 'Шаңырақ', 'Shanyraq', 'Şañyraq'], ['Ауэзов', 'Әуезов', 'Auezov'], ['Наурызбай', 'Nauryzbay', 'Nauryzbai'], ['Юго-Восток', 'Yugo-Vostok'], ['Щучинск', 'Shchuchinsk']]) {
    const k = same.map(M.skel);
    assert.ok(k.every(x => x === k[0]), same.join() + ' → ' + k.join());
  }
  assert.equal(M.skel('11 микрорайон').slice(0, 2), '11');
});
test('edit distance counts a swap of neighbours as one step', () => {
  assert.equal(M.editDist('medeu', 'medue'), 1);
  assert.equal(M.editDist('medeu', 'medeu'), 0);
  assert.equal(M.editDist('almati', 'almat'), 1);
  assert.ok(M.editDist('medeu', 'bostandik', 2) > 2);
});
const T = (name, city, rows) => test(name, () => { for (const [t, ...want] of rows) assert.deepEqual(find(t, city), want, `«${t}» (${city})`); });
T('two districts typed in any language and case', 'oskemen', [
  ['Сравни Медеуский район и Есиль', 'almaty-medeuskiy', 'astana-esil-district'],
  ['Медеуский и Бостандыкский', 'almaty-medeuskiy', 'almaty-bostandiq-district'],
  ['Медеу ауданы мен Есіл ауданын салыстыр', 'almaty-medeuskiy', 'astana-esil-district'],
  ['compare Medeu and Yesil', 'almaty-medeuskiy', 'astana-esil-district'],
  ['чем медеуский район лучше алмалинского', 'almaty-medeuskiy', 'almaty-almaly-district'],
  ['Юго-Восток и Майкудук', 'karaganda-yugo-vostok', 'karaganda-maikuduk'],
]);
T('typing mistakes', 'almaty', [
  ['Медеускый район', 'almaty-medeuskiy'],
  ['бостондыкский', 'almaty-bostandiq-district'],
  ['алмалынский', 'almaty-almaly-district'],
  ['ауезовский район', 'almaty-auezov-district'],
  ['турксибкий', 'almaty-turksib-district'],
  ['Наурызбайскй и Жетысускй', 'almaty-nauryzbay-district', 'almaty-jetisu-district'],
  ['майкудк', 'karaganda-maikuduk'],
]);
T('case endings, Russian and Kazakh', 'oskemen', [
  ['воздух в Медеуском районе', 'almaty-medeuskiy'],
  ['Медеуде ауа қандай', 'almaty-medeuskiy'],
  ['на Юго-Востоке', 'karaganda-yugo-vostok'],
  ['юговосток', 'karaganda-yugo-vostok'],
  ['в Жилгородке', 'aktobe-zhilgorodok'],
  ['в Новой Гавани', 'oskemen-novaya-gavan'],
  ['на левом берегу', 'oskemen-left-bank'],
  ['Есілде ауа', 'astana-esil-district'],
  ['в Пришахтинске', 'karaganda-prishakhtinsk'],
]);
T('cities: old and new names, cases', 'oskemen', [
  ['Алматы и Астана', 'almaty', 'astana'],
  ['Алматыда ауа қандай', 'almaty'],
  ['Алматы мен Астананы салыстыр', 'almaty', 'astana'],
  ['Қарағандының ауасы', 'karaganda'],
  ['погода в Семее', 'semey'],
  ['что в Уральске', 'oral'],
  ['Оралда', 'oral'],
  ['в Петропавловске', 'petropavl'],
  ['петропавл', 'petropavl'],
  ['Алматы и опять Алматы', 'almaty'],
  ['усть каменогорск', 'oskemen'],
  ['Ust-Kamenogorsk', 'oskemen'],
  ['Өскеменде', 'oskemen'],
  ['алма-ата', 'almaty'],
  ['чимкент', 'shymkent'],
  ['капчагай', 'konaev'],
  ['Кзылорда', 'kyzylorda'],
  ['нур-султан', 'astana'],
  ['Караганде и Павлодаре', 'karaganda', 'pavlodar'],
]);
T('an oblast means its centre', 'almaty', [
  ['Мангистауская область', 'aktau'],
  ['в Актюбинской области', 'aktobe'],
  ['область Абай', 'semey'],
  ['Абай облысы', 'semey'],
  ['Восточно-Казахстанская область', 'oskemen'],
  ['вко', 'oskemen'],
  ['Жетысуская область', 'taldykorgan'],
  ['Алматинская область', 'konaev'],
]);
T('a district with the name of a city', 'astana', [
  ['район Алматы', 'astana-almaty-district'],
  ['Алматы ауданы', 'astana-almaty-district'],
  ['в районе Алматы', 'astana-almaty-district'],
  ['Алматы', 'almaty'],
  ['сравни районы Алматы и Сарыарка', 'astana-almaty-district', 'astana-sariarqa-district'],
]);
T('a city beside a district says which one is meant', 'almaty', [
  ['Медеуский район Алматы', 'almaty-medeuskiy'],
  ['Медеуский (Алматы) и Есиль (Астана)', 'almaty-medeuskiy', 'astana-esil-district'],
  ['центр Павлодара', 'pavlodar-centre'],
  ['центр Павлодара и центр Караганды', 'pavlodar-centre', 'karaganda-centre'],
  ['Самал в Уральске', 'oral-samal'],
  ['самал 2 шымкент', 'shymkent-mkr.samal-2'],
  ['Медеуский район и Алматы', 'almaty-medeuskiy', 'almaty'],
  ['Медеуский и Астана', 'almaty-medeuskiy', 'astana'],
]);
T('microdistricts', 'almaty', [
  ['Самал-2', 'almaty-mkr.samal-2'],
  ['самал 2', 'almaty-mkr.samal-2'],
  ['самал2', 'almaty-mkr.samal-2'],
  ['мкр. Орбита-3', 'almaty-mkr.orbita-3'],
  ['Аксай 3А', 'almaty-mkr.aksay-3a'],
  ['живу в микрорайоне Самал-2', 'almaty-mkr.samal-2'],
  ['8 микрорайон', 'almaty-mkr.8-mikrorayon'],
  ['в 8-м микрорайоне', 'almaty-mkr.8-mikrorayon'],
  ['8-ші шағын аудан', 'almaty-mkr.8-mikrorayon'],
]);
T('ordinary words are districts only where such a district is meant', 'oskemen', [
  ['что с воздухом в центре', 'oskemen-centre'],
  ['орталықта ауа қандай', 'oskemen-centre'],
  ['в Защите жарко', 'oskemen-zashchita'],
]);
T('no such district here: nothing', 'almaty', [['что с воздухом в центре'], ['в центре города жарко'], ['где восток']]);
const PLAIN = ['где хуже всего дышать', 'какая сегодня погода', 'где самый зелёный район', 'самый зелёный квартал', 'покажи самые жаркие районы', 'что поможет', 'есть ли связь зелени и жары', 'привет', 'спасибо большое', 'что ты умеешь',
  'где лучше жить с ребёнком', 'а почему', 'какие данные ты используешь', 'топ 5 районов', 'топ 12', 'семь районов', 'сколько районов', 'где много деревьев', 'в какое время года хуже воздух', 'что такое PM2.5', 'как считается индекс комфорта',
  'где удобно без машины', 'какой район лучший для пробежки', 'на сколько градусов жарче', 'когда проветривать', 'можно ли гулять сегодня', 'завтра будет дождь', 'самый чистый воздух', 'где больше всего частных домов', 'если добавить 10% зелени', 'посоветуй район', 'мой район',
  'ең лас ауа қай жерде', 'сәлем', 'рахмет', 'бүгін ауа қандай', 'қай ауданда ең жақсы', 'балалармен қайда тұрған жақсы', 'не істей аласың', 'ең жасыл аудан', 'ең ыстық аудандар', 'менің ауданым', 'неге', 'ең жайлы аудан', 'болашақта не болады', 'қай жерде жайлы тұруға болады', 'лучший район для семьи с детьми', 'сравни два района', 'почему там грязный воздух', 'куда переехать', 'как установить приложение', 'зимой хуже', 'что хорошего', 'почему жарко', 'есть ли там парк', 'а транспорт',
  'where is the air the worst', 'best district for running', 'what can you do', 'hello', 'why', 'which district has the most trees', 'weather today', 'how is the index calculated', 'top 3 districts', 'most comfortable place to live', 'my district'];
test('ordinary questions name no place, whatever city is open', () => {
  for (const c of ['almaty', 'astana', 'oskemen', 'taraz', 'oral', 'pavlodar']) for (const q of PLAIN) assert.deepEqual(find(q, c), [], `«${q}» (${c})`);
});
test('suggestions while typing: the open city first, then the country', () => {
  assert.equal(first('мед'), 'almaty-medeuskiy');
  assert.equal(first('алма', 'astana'), 'almaty');
  assert.equal(first('самал', 'taldykorgan'), 'taldykorgan-samal');
  assert.equal(first('самал уральск'), 'oral-samal');
  assert.equal(first('уральск самал'), 'oral-samal');
  assert.equal(first('есел'), 'astana-esil-district');
  assert.equal(first('бостандык'), 'almaty-bostandiq-district');
  assert.equal(first('бостондык'), 'almaty-bostandiq-district');
  assert.equal(first('center', 'karaganda'), 'karaganda-centre');
  assert.equal(first('центр', 'pavlodar'), 'pavlodar-centre');
  assert.equal(first('12', 'aktau'), 'aktau-mkr.12-mikrorayon');
  assert.equal(first('zhana orda'), 'oral-zhana-orda');
  assert.equal(first('усть'), 'oskemen');
  assert.equal(first('өске', 'almaty'), 'oskemen');
  assert.equal(first('район алматы'), 'astana-almaty-district');
  assert.equal(first('орбита 3', 'almaty'), 'almaty-mkr.orbita-3');
  assert.equal(first('мангистау', 'almaty'), 'aktau');
  assert.equal(first(''), null);
  assert.equal(first('   '), null);
  assert.equal(first('щщщщ'), null);
  assert.equal(first('123456789'), null);
});
test('suggestions can be limited: count, kinds, without some area', () => {
  open('almaty');
  assert.ok(M.suggest('а', { n: 5 }).length <= 5);
  assert.ok(M.suggest('алматы', { kinds: ['dist', 'place'] }).every(r => r.a.kind !== 'city'));
  assert.ok(!M.suggest('медеу', { not: 'almaty-medeuskiy' }).some(r => M.areaKey(r.a) === 'almaty-medeuskiy'));
  const twice = M.suggest('самал', { n: 40 }).map(r => M.areaKey(r.a));
  assert.equal(new Set(twice).size, twice.length);
});
test('without the catalogue only the open city and the list of cities are known', () => {
  const keep = { ...M.KZ };
  Object.assign(M.KZ, { c: {}, map: null, st: 'idle', placed: false });
  M.setOpen({ id: 'oskemen', ds: keep.c.oskemen.ds, bounds: keep.c.oskemen.bounds, base: keep.c.oskemen.base });
  assert.deepEqual(M.findAreas('Ульба').map(h => h.a.ru), ['Ульба']);
  assert.deepEqual(M.findAreas('Медеуский').map(h => h.a.ru), []);
  assert.deepEqual(M.findAreas('в Алматы').map(h => h.id), ['almaty']);
  Object.assign(M.KZ, keep);
});
test('a name that several cities have reports the others', () => {
  open('almaty');
  const [h] = M.findAreas('Акжайык');
  assert.ok(['atyrau', 'oral'].includes(h.a.city));
  assert.ok(h.alts.some(a => a.city !== h.a.city && ['atyrau', 'oral'].includes(a.city)));
});
test('fast enough for typing: a long question over the whole country', () => {
  open('almaty');
  M.findAreas('прогрев');
  const t0 = performance.now();
  for (let i = 0; i < 20; i++) M.findAreas('скажи пожалуйста чем отличается медеускый район алматы от бостондыкского и где лучше жить семье с двумя детьми ' + i);
  const ms = (performance.now() - t0) / 20;
  assert.ok(ms < 40, ms.toFixed(1) + ' ms');
});
