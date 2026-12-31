// ============ names: the places a person means, in Russian, Kazakh or Latin letters, with typing mistakes ============
// skel() turns «Жетысу», «Жетісу», "Zhetysu" and "Jetisu" into one string, stemOf() drops Russian case endings. Names are
// compared as whole phrases without spaces, so «Юго-Восток», «юго восток» and «юговосток» are one name. findAreas() finds
// the places named in a sentence, suggest() completes what is being typed; both know every place of the catalogue.
const SKEL = { а: 'a', ә: 'a', б: 'b', в: 'v', г: 'g', ғ: 'g', д: 'd', е: 'e', ё: 'e', э: 'e', ж: 'j', з: 'z', и: 'i', й: 'i', і: 'i', ы: 'i', к: 'k', қ: 'k', л: 'l', м: 'm', н: 'n', ң: 'n', о: 'o', ө: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ү: 'u', ұ: 'u',
  ф: 'f', х: 'h', һ: 'h', ц: 'c', ч: 'C', ш: 'S', щ: 'S', ъ: '', ь: '', ю: 'iu', я: 'ia' };
const SKLAT = [[/shch|sch|sh|ş/g, 'S'], [/ch|ç/g, 'C'], [/zh/g, 'j'], [/kh/g, 'h'], [/gh/g, 'g'], [/c/g, 'k'], [/ts/g, 'c'], [/x/g, 'ks'], [/q/g, 'k'], [/w/g, 'u'], [/(^|[^a-z]|[aeiou])ye/g, '$1e'], [/y/g, 'i']];
function skel(s) {
  let t = String(s || '').toLowerCase().replace(/ş/g, 'sh').replace(/ç/g, 'ch').replace(/ı/g, 'i').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ье/g, 'ие');
  if (/[a-z]/.test(t)) for (const [re, to] of SKLAT) t = t.replace(re, to);
  return t.replace(/[^a-z0-9SC]/g, c => (SKEL[c] != null ? SKEL[c] : c)).replace(/([a-zSC])\1+/g, '$1');
}
const SKENDS = 'ogo ego omu emu imi ami iami aia eia uiu oiu eiu iam iah oi ei om em im am ah ih ie oe ia iu a u e i o'.split(' ').sort((a, b) => b.length - a.length);
function stemOf(k) {
  let s = k;
  for (const e of SKENDS) if (s.length - e.length >= 3 && s.endsWith(e)) { s = s.slice(0, -e.length); break; }
  return s.replace(/([^aeiou])[oe]([kc])$/, '$1$2'); // городок — городке
}
// Kazakh case endings, on the skeleton: Алматыда, Астананың, Есілде
const KKEND = 'daginin deginin dagi degi tagi tegi ndagi ndegi nin din tin nda nde dan den tan ten nan nen men ben pen ga ge ka ke na ne ni di ti da de ta te'.split(' ').sort((a, b) => b.length - a.length);
// letters to add, drop, replace or swap with the neighbour; stops counting beyond `max`
function editDist(a, b, max = 9) {
  const n = a.length, m = b.length;
  if (Math.abs(n - m) > max) return max + 1;
  let p2 = null, p = Array.from({ length: m + 1 }, (_, j) => j);
  for (let i = 1; i <= n; i++) {
    const c = [i];
    let lo = i;
    for (let j = 1; j <= m; j++) {
      const same = a[i - 1] === b[j - 1];
      let v = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (same ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, p2[j - 2] + 1);
      c[j] = v;
      if (v < lo) lo = v;
    }
    if (lo > max) return max + 1;
    p2 = p; p = c;
  }
  return p[m];
}
const typos = n => (n < 5 ? 0 : n < 8 ? 1 : 2);

// words that say what kind of place follows; they are not part of a name
const PTYPE = [['dist', /^(raion(a|e|u|om|i|ov|ah|am|ami)?|audan.*|distrikt.*)$/], ['mkr', /^(mikroraion.*|mkrn?|mikr|Sagin|mikrodistrikt.*)$/], ['kv', /^(kvartal.*|oram.*)$/], ['jk', /^jk$/], ['obl', /^(oblast.*|oblis.*|obl|region.*)$/],
  ['st', /^(ulic.*|ul|prospekt.*|prkt|pereulok.*|pereulk.*|bulvar.*|Sose|ploSad.*|proezd.*|tupik|koSe.*|koS|dangil.*|dang|tuiigi|street|avenue|aveniu|lane|road)$/]];
const PWORD = /\d+\s*[-–—]\s*\d+(?!\p{L})|\d+(?:[.,]\d+)?\p{L}{0,2}(?![\p{L}\d])|\d+|\p{L}+/gu;
function wordsOf(text) {
  const t = String(text || '').replace(/(\d)-?(?:нші|інші|ші|шы|ая|ый|ой|ое|ого|го|му|ом|ем|й|я|е|м|х|st|nd|rd|th)(?!\p{L})/giu, '$1').replace(/(^|[^\p{L}])р-?н(?!\p{L})/giu, '$1район').replace(/(^|[^\p{L}])м-?о?н(?!\p{L})/giu, '$1мкр');
  const out = [];
  let end = 0;
  for (const m of t.matchAll(PWORD)) {
    const s = /^\d/.test(m[0]) ? m[0].toLowerCase().replace(/\s*[-–—]\s*/, '-').replace(/\p{L}+$/u, skel) : skel(m[0]), ty = PTYPE.find(p => p[1].test(s));
    const w = { raw: m[0], s, m: /^\d/.test(s) ? s : stemOf(s), ty: ty ? ty[0] : null, brk: /[,;:()/|«»"“”]|[.!?]\s/.test(t.slice(end, m.index)), cap: /^\p{Lu}/u.test(m[0]) };
    if (w.ty === 'dist' && out.length && out[out.length - 1].s === 'Sagin') w.ty = 'mkr'; // шағын аудан
    out.push(w);
    end = m.index + m[0].length;
  }
  return out;
}

// ---------------- the index of names ----------------
const CITYNAMES = { astana: ['Нур-Султан', 'Нұр-Сұлтан', 'Нурсултан', 'Целиноград', 'Акмола'], almaty: ['Алма-Ата'], shymkent: ['Чимкент'], semey: ['Семипалатинск', 'Семск'], kokshetau: ['Кокчетав', 'Кокше'], aktobe: ['Актюбинск'], konaev: ['Кунаев', 'Капчагай', 'Капшагай', 'Қапшағай'], atyrau: ['Гурьев'],
  taraz: ['Джамбул'], taldykorgan: ['Талдык', 'Талды-Курган'], karaganda: ['Қарағанды'], kostanay: ['Кустанай'], kyzylorda: ['Кзылорда', 'Кзыл-Орда'], petropavl: ['Петропавл'], turkistan: ['Туркестан', 'Түркістан'], zhezkazgan: ['Джезказган'], oskemen: ['Усть-Каман', 'Ust-Kamenogorsk', 'Оскемен'] };
// an oblast stands for its centre; the last ones are clear without the word «область»
const OBLNAMES = { semey: ['Абай', 'Абайская', '|Абайская область', '|Абай облысы'], kokshetau: ['Акмолинская', 'Ақмола', '|Акмолинская', '|Акмолинская область'], aktobe: ['Актюбинская', 'Ақтөбе'], konaev: ['Алматинская', 'Алматы'], atyrau: ['Атырауская', 'Атырау'], oral: ['Западно-Казахстанская', 'Батыс Қазақстан', 'West Kazakhstan', '|ЗКО', '|БҚО'],
  taraz: ['Жамбылская', 'Жамбыл', 'Джамбульская'], taldykorgan: ['Жетысуская', 'Жетысу', 'Жетісу'], karaganda: ['Карагандинская', 'Қарағанды'], kostanay: ['Костанайская', 'Қостанай'], kyzylorda: ['Кызылординская', 'Қызылорда'], aktau: ['Мангистауская', 'Маңғыстау', '|Мангистау', '|Маңғыстау', '|Mangystau'],
  pavlodar: ['Павлодарская', 'Павлодар'], petropavl: ['Северо-Казахстанская', 'Солтүстік Қазақстан', 'North Kazakhstan', '|СКО', '|СҚО'], turkistan: ['Туркестанская', 'Түркістан'], zhezkazgan: ['Улытауская', 'Ұлытау', '|Улытау', '|Ұлытау'], oskemen: ['Восточно-Казахстанская', 'Шығыс Қазақстан', 'East Kazakhstan', '|ВКО', '|ШҚО'] };
// names that are also ordinary words: in a sentence they mean a place only in the open or named city, or beside «район», «мкр»
const PGEN = new Set(('центр орталық centre center центральный восток запад север юг восточный западный северный южный шығыс батыс солтүстік оңтүстік мирный бейбіт защита дружба достық труд труда еңбек весна мечта комфорт история современный премьера элемент маяк заря искра юность радуга прибой роща тоғай спутник космос вымпел гавань айлақ ' +
  'сапфир кристалл алмаз жемчужина солнечный степной светлый заречный пригородный приморский аэропорт әуежай строитель құрылысшы металлург химик энергетик нефтяник мұнайшы геолог речник связист вагонник локомотив автомобилист авиатор дорожник доброволец ударник ударный урожай береке берекет тыныштық уют элитный спортивный научный ' +
  'столичный треугольник стрелка созвездие сатурн венера москва берлин вашингтон казахстан азербайджан шанхай бавария гималаи алтай алатау каспий первомайка театральный опера легенда аврора атмосфера аманат фаворит миллениум панорама инфинити родничок рябинушка заводской промышленный дачный тепличный цементный силикатный ' +
  'жаңа новый старый жайлы жақсы болашақ келешек бақыт достар арман әлем алем кадам қадам саят саяхат мерей жарық жұлдыз наурыз күншығыс бірлік игілік ширина талас абай арай времена года зелёный квартал золотой квадрат кирпичный лодочный комсомольский студгородок телецентр хабар пресс профит финансист тумар орман жасыл толық аман ' +
  'западная часть восточная часть южная часть северная часть лазурный береза сая жалын медиков умит үміт женис жеңіс жастар балауса ортақ сәуле сауле нұр алтын мирас самгау астана алматы тараз атырау туркестан рахат игилик енбек аса санаторий форум форт город сити city amir комета океан план время друзья природы белый зенит оазис')
  .split(' ').map(w => stemOf(skel(w))));
// everyday words of questions: never a misspelt name
let PSTOP = null;
const stopWords = () => PSTOP || (PSTOP = new Set(('а и в во на с со к по из за о об у от до для при над под без или либо но не ни же ли бы то это этот эта эти там тут здесь где куда когда как какой какая какое какие каком какую чем что кто почему зачем сколько насколько есть нет да все всё всех весь вся самый самая самое самые самых очень много мало больше меньше более менее всего лучше хуже лучший худший лучшее ' +
  'покажи показать скажи расскажи объясни сравни сравнить сравнение найди посоветуй подскажи выбери дай открой посчитай расчет воздух воздуха воздухом воздухе жара жарко жары жаре жаркий тепло холод холодно погода погоды погоду дождь снег ветер ветра мороз сегодня завтра вчера сейчас утром вечером днем ночью неделя неделю день зелень зелени зеленый зелёный деревья деревьев парк парки ' +
  'транспорт транспорта остановка остановки остановок автобус машина машины застройка застройки плотность дома домов частный частных частные индекс комфорт комфорта комфортно комфортный район районы города город городе городу городом страна стране страны казахстан казахстане казахстана область области области лето летом зима зимой весной осенью ' +
  'жить живу жилье переехать семья семьи семье ребенок ребёнок ребенком ребёнком дети детей детьми пробежка пробежки бегать бег гулять гуляем прогулка прогулки проветривать велосипед астма аллергия пожилой пожилые дышать дышится чистый чистая грязный грязная шум тихо тихий спокойный удобно удобный добавить добавим если убрать посадить газ уголь ' +
  'угля поможет помочь помощь мера меры план проблема проблемы связь зависит норма нормы данные данных источник спутник считается считаешь сделать можно нужно надо привет здравствуй здравствуйте спасибо большое пока умеешь можешь делаешь меня мне мой моя мое моё моем моём моего тебя ты вы мы он она они его её их топ первый семь шесть пять четыре три два один десять градус градусов градуса процент процентов ' +
  'около рядом возле между среди про против против чего сама само себя какого свой своего своем показатель показатели рейтинг место места площадь население людей человек человека цена стоит купить снять квартира квартиру квартира школа школы садик больница магазин отличается разница одинаковый похож похожи похожий похожие ' +
  'қай қайда қайдан қандай қанша неге неліктен қашан кім не нені ма ме ба бе па пе ең өте көп аз ауа ауасы ауаны ауаның ыстық жылы суық ауа райы жаңбыр бүгін ертең кеше қазір жасыл желек ағаш саябақ аялдама көлік үй үйлер жеке индекс жайлылық жақсы жаман нашар таза лас ластанған және мен пен бен немесе бар жоқ бол болады болса ' +
  'көрсет айт салыстыр салыстыру тап ұсын сәлем салем рахмет аласың істей менің маған сен сіз біз олар бала балалар балалармен балаларға отбасы тұру тұрған тұрамын жүгіру серуен көмектеседі шара шаралар мәселе байланыс деректер қала қаласы қалада қалалар ел елде облыс жаз жазда қыс қыста аудан туралы үшін бойынша арасында айырмашылық ұқсас ' +
  'the a an and or of in on at to for from with is are was be do does did can could should would what where which who why when how much many most least best worst better good bad air weather today tomorrow now week rain wind snow hot heat hottest cool cold cooler warm green greenery greenest trees tree park parks transport bus stop stops car built density index comfort comfortable ' +
  'place places city cities district districts live living move family kids child children run running walk walking bike asthma allergy old show tell compare find give me my mine you your it its this that these those help measure measures plan problem problems link linked data source sources calculated than vs versus between similar like near number top hello hi hey thanks thank add more less if there any all about not no yes one two three clean dirty polluted pollution pm aqi co no2 ndvi')
  .split(' ').flatMap(w => [skel(w), stemOf(skel(w))])));

const NIDX = { c: null, placed: null, city: null, list: null };
function nameEntry(kind, id, a, names, o = {}) {
  const v = [], seen = new Set();
  for (const nm of names) {
    const all = wordsOf(nm), w = all.filter(x => !x.ty), ty = (all.find(x => x.ty) || {}).ty || null;
    if (!w.length) continue;
    const k = w.map(x => x.s).join(''), letters = k.replace(/[^a-zSC]/g, '').length;
    if (seen.has(k + ty)) continue;
    seen.add(k + ty);
    v.push({ k, m: w.map(x => x.m).join(''), dg: k.replace(/[^0-9-]/g, ''), w: w.map(x => x.s), ty, bare: letters < 3, gen: PGEN.has(w.map(x => x.m).join('')) });
  }
  return { kind, id, a, v, jk: v.some(x => x.ty === 'jk'), ...o };
}
function nameIndex() {
  if (NIDX.list && NIDX.c === KZ.c && NIDX.placed === KZ.placed && NIDX.city === CITY) return NIDX;
  const list = [], full = {};
  for (const c of CITIES) {
    list.push(nameEntry('city', c.id, null, [...c.n, ...(CITYNAMES[c.id] || [])]));
    const o = OBLNAMES[c.id] || [], own = o.filter(x => x[0] !== '|'), free = o.filter(x => x[0] === '|').map(x => x.slice(1));
    if (own.length) list.push(nameEntry('obl', c.id, null, own));
    if (free.length) list.push(nameEntry('obl', c.id, null, free, { free: true }));
    const H = KZ.c[c.id], O = CITY && CITY.id === c.id ? CITY : null, ds = O ? (O.custom && H ? [...O.ds, ...H.ds] : O.ds) : H ? H.ds : [];
    for (const d of ds) list.push(nameEntry('dist', c.id, d, [d.label, d.ru, d.kk || kkName(d), d.en].filter(Boolean)));
    for (const p of H ? H.places : []) list.push(nameEntry('place', c.id, p, [p.ru, p.kk, p.en].filter(Boolean)));
  }
  const k = new Map(), m = new Map(), put = (M, key, x) => { const l = M.get(key); if (l) l.push(x); else M.set(key, [x]); };
  const cityKeys = new Set(list.filter(e => e.kind === 'city').flatMap(e => e.v.map(v => v.k)));
  list.forEach(e => { if (e.a) e.twin = e.v.some(v => cityKeys.has(v.k)); });
  list.forEach(e => e.v.forEach(v => { put(k, v.k, { e, v }); if (!v.bare) put(m, v.m, { e, v }); }));
  for (const key of k.keys()) if (key.length >= 4) (full[key.length] = full[key.length] || []).push(key);
  return Object.assign(NIDX, { c: KZ.c, placed: KZ.placed, city: CITY, list, k, m, full });
}
const digits = k => k.replace(/[^0-9-]/g, '');

// ---------------- places named in a sentence ----------------
// → [{ a, id, kind, s, from, to, alts }] in the order of the text; a: the area (null for a city while the catalogue is not here)
function findAreas(text) {
  const W = wordsOf(text), X = nameIndex(), STOP = stopWords(), openId = CITY ? CITY.id : S.city, spans = [];
  const said = W.filter(w => !w.ty).length;
  for (let i = 0; i < W.length; i++) {
    if (W[i].ty) continue;
    for (let j = i; j < Math.min(W.length, i + 5); j++) {
      if (W[j].ty || (j > i && W[j].brk)) break;
      const w = W.slice(i, j + 1), J = w.map(x => x.s).join(''), Jm = w.map(x => x.m).join(''), last = w[w.length - 1].s, hits = new Map();
      if (w.every(x => STOP.has(x.s) && !PGEN.has(x.m))) continue;
      const add = (l, s) => { for (const { e, v } of l || []) { const h = hits.get(e); if (!h || h.s < s) hits.set(e, { e, v, s }); } };
      add(X.k.get(J), 1);
      if (Jm.length >= 3) add(X.m.get(Jm), 0.96);
      for (const e of KKEND) if (last.length - e.length >= 3 && last.endsWith(e)) add(X.k.get(J.slice(0, -e.length)), 0.95);
      const L1 = i && !W[i].brk ? W[i - 1].ty : null, R1 = j + 1 < W.length && !W[j + 1].brk ? W[j + 1].ty : null, near = [L1, R1].filter(Boolean), alone = said === w.length;
      if (!hits.size && !w.some(x => STOP.has(x.s) || STOP.has(x.m))) {
        const tol = near.length || alone ? Math.max(1, typos(J.length)) : typos(J.length), dg = digits(J);
        if (J.length >= 4 && tol) for (let n = J.length - tol; n <= J.length + tol; n++) for (const key of X.full[n] || []) {
          if (key[0] !== J[0] && J.length < 7) continue;
          const l = X.k.get(key), d = Math.min(editDist(J, key, tol), Jm.length > 4 && l[0].v.m.length > 4 ? editDist(Jm, l[0].v.m, tol) : 9);
          if (d <= Math.min(tol, Math.max(1, typos(key.length))) && digits(key) === dg) add(l, 0.9 - 0.1 * d);
        }
      }
      if (hits.size) spans.push({ i, j, L1, R1, alone, cap: w.some((x, n) => x.cap && i + n > 0), hits: [...hits.values()] });
    }
  }
  // a type word between two names belongs to one of them: «Медеуский район Алматы», «Алматы, район Есиль»
  const area = sp => sp.hits.some(h => h.e.kind === 'dist' || h.e.kind === 'place'), city = sp => sp.hits.some(h => h.e.kind === 'city');
  const left = W.map((w, t) => { if (!w.ty) return false; const l = spans.filter(sp => sp.j === t - 1 && sp.R1 && area(sp)); return l.length > 0 && !(l.every(city) && spans.some(sp => sp.i === t + 1 && sp.L1 && area(sp) && !city(sp))); });
  for (const sp of spans) sp.near = [sp.L1 && !left[sp.i - 1] ? sp.L1 : null, sp.R1 && (left[sp.j + 1] || !area(sp)) ? sp.R1 : null].filter(Boolean);
  const has = (sp, ...t) => sp.near.some(x => t.includes(x));
  // the cities named in the text: they say where a district is
  const named = [];
  for (const sp of spans) {
    if (has(sp, 'st')) continue;
    const c = sp.hits.filter(h => h.e.kind === 'city' && !has(sp, 'obl', 'dist', 'mkr', 'jk')).sort((a, b) => b.s - a.s)[0];
    if (c && (c.s >= 0.95 || c.v.k.length >= 5)) named.push({ id: c.e.id, i: sp.i, j: sp.j, s: c.s });
  }
  const gap = (sp, n) => (n.i > sp.j ? n.i - sp.j : sp.i > n.j ? sp.i - n.j + 0.5 : 0);
  const there = (id, sp) => Math.min(...named.filter(n => n.id === id).map(n => gap(sp, n) || 99), 99);
  const order = id => CITIES.findIndex(c => c.id === id);
  const picks = [];
  for (const sp of spans) {
    if (has(sp, 'st')) continue;
    const typed = has(sp, 'dist', 'mkr', 'jk', 'kv'), isCity = city(sp), distToo = sp.hits.some(h => h.e.kind === 'dist'), oblToo = sp.hits.some(h => h.e.kind === 'obl');
    const most = sp.i > 0 && /^(sami|samaia|samoe|samie|samih|en|most|the|naibolee|dlia)$/.test(W[sp.i - 1].s) && !sp.cap;
    if (most && sp.hits.every(h => h.v.gen || h.e.id === 'semey')) continue; // «самый зелёный квартал», «для семей»
    const ok = sp.hits.filter(({ e, v, s }) => {
      const here = e.id === openId || there(e.id, sp) < 99, len = v.k.length;
      if (has(sp, 'obl') && oblToo) return e.kind === 'obl' && !e.free;
      if (e.kind === 'obl') return !!e.free;
      if (e.kind === 'city') return !(has(sp, 'dist') && distToo) && (s >= 0.95 || len >= 5);
      if (v.bare) return v.ty === 'kv' ? has(sp, 'kv') : has(sp, 'mkr');
      if (isCity && !typed) return false; // «Алматы» is the city, «район Алматы» the district
      if (v.gen) return sp.alone || (typed && (here || sp.cap)) || (here && (e.kind === 'dist' || sp.cap));
      if (e.kind === 'dist') return true;
      return typed || sp.alone || (here ? s >= 0.95 || len >= 6 : s >= 0.95 && len >= 5);
    }).map(h => {
      const n = there(h.e.id, sp);
      return { ...h, p: h.s * 100 + (n < 99 ? 60 - Math.min(n, 20) : 0) + (h.e.id === openId ? 25 : 0) + (h.e.kind === 'city' ? 20 : h.e.kind === 'dist' ? 10 + (has(sp, 'dist') ? 30 : 0) : has(sp, 'mkr', 'jk', 'kv') ? 30 : 0) - order(h.e.id) * 0.2 };
    }).sort((a, b) => b.p - a.p);
    if (ok.length) picks.push({ ...sp, ok });
  }
  // the longest name first: «Самал-2» before «Самал»; a sure one before a misspelt one
  picks.sort((a, b) => (b.ok[0].s >= 0.95) - (a.ok[0].s >= 0.95) || b.j - b.i - (a.j - a.i) || b.ok[0].s - a.ok[0].s || a.i - b.i);
  const used = new Array(W.length).fill(false), out = [];
  for (const p of picks) {
    let free = true;
    for (let n = p.i; n <= p.j; n++) if (used[n]) free = false;
    if (!free) continue;
    for (let n = p.i; n <= p.j; n++) used[n] = true;
    const { e, s } = p.ok[0], cityOf = e.kind === 'city' || e.kind === 'obl';
    out.push({ a: cityOf ? cityArea(e.id) : e.a, id: e.id, kind: cityOf ? 'city' : e.kind, s, from: p.i, to: p.j, alts: p.ok.slice(1).filter(h => h.s >= s - 0.05 && h.e.a && h.e.a !== e.a).map(h => h.e.a) });
  }
  out.sort((a, b) => a.from - b.from);
  // «Медеуский район Алматы»: the city only says where the district is, unless «и», «с» stand between
  const joint = new Set(['i', 's', 'so', 'ili', 'protiv', 'men', 'pen', 'ben', 'jane', 'nemese', 'and', 'or', 'uith', 'vs', 'versus', 'than', 'Cem', 'ot']);
  const res = out.filter(h => {
    if (h.kind !== 'city') return true;
    const own = out.filter(x => x.kind !== 'city' && x.id === h.id).sort((a, b) => Math.abs(a.from - h.from) - Math.abs(b.from - h.from))[0];
    if (!own) return true;
    const [lo, hi] = own.from < h.from ? [own.to + 1, h.from] : [h.to + 1, own.from];
    return W.slice(lo, hi).some(w => joint.has(w.s));
  });
  const seen = new Set();
  return res.filter(h => { const k = h.kind + h.id + (h.a && h.kind !== 'city' ? h.a.ru + h.a.i : ''); if (seen.has(k)) return false; seen.add(k); return true; });
}

// ---------------- while typing ----------------
// streets of the open city as entries of the same kind
const buildStreets = names => ((names && names.streets) || []).map(([ru, en, kk, bb, line]) => nameEntry('street', '', null, [ru, kk, en].filter(Boolean), { name: ru, en, kk, bb, line, len: Math.hypot(bb[2] - bb[0], bb[3] - bb[1]) }));
function nameScore(J, Jm, q, v) {
  if (v.k === J) return 100;
  if (Jm.length >= 3 && v.m === Jm) return 96;
  if (v.k.startsWith(J)) return 90 - Math.min(9, (v.k.length - J.length) * 0.5);
  if (q.length === 1 && v.w.length > 1 && v.w.some(w => w.startsWith(J))) return 78;
  if (q.length > 1 && q.every(x => v.w.some(w => w.startsWith(x.s) || (x.m.length >= 3 && w.startsWith(x.m))))) return 76;
  if (J.length >= 3 && v.k.includes(J)) return 62;
  if (J.length < 4 || digits(J) !== v.dg.slice(0, digits(J).length)) return 0;
  const t = J.length < 5 ? 1 : typos(J.length), d = Math.min(editDist(J, v.k, t), editDist(Jm, v.m, t));
  if (d <= t) return 72 - 9 * d;
  if (v.k.length > J.length) { const p = editDist(J, v.k.slice(0, J.length), t); if (p <= t) return 58 - 9 * p; }
  return 0;
}
// o: { n, kinds, not: key to leave out, streets } → [{ a | st, id, kind, s }], best first
function suggest(text, o = {}) {
  const W = wordsOf(text), q = W.filter(w => !w.ty), tys = W.map(w => w.ty).filter(Boolean), X = nameIndex(), openId = CITY ? CITY.id : S.city, found = new Map();
  if (!q.length) return [];
  const J = q.map(w => w.s).join(''), Jm = q.map(w => w.m).join('');
  if (J.length < 2 && q[0].raw.length > 2) return []; // «щщщ»
  // «самал уральск»: the rest of the words are looked for in the named city
  const splits = [];
  if (q.length > 1) for (const n of [1, 2]) for (const head of [true, false]) {
    if (n >= q.length) continue;
    const c = head ? q.slice(0, n) : q.slice(-n), r = head ? q.slice(n) : q.slice(0, -n), l = [...(X.k.get(c.map(w => w.s).join('')) || []), ...(X.m.get(c.map(w => w.m).join('')) || [])].find(h => h.e.kind === 'city');
    if (l) splits.push({ id: l.e.id, r, J: r.map(w => w.s).join(''), Jm: r.map(w => w.m).join('') });
  }
  for (const e of o.streets ? [...X.list, ...o.streets] : X.list) {
    const kind = e.kind === 'obl' ? 'city' : e.kind;
    if (o.kinds && !o.kinds.includes(kind)) continue;
    if (e.kind === 'obl' && e.free && !tys.includes('obl') && J.length < 3) continue;
    let s = 0;
    for (const v of e.v) {
      let x = nameScore(J, Jm, q, v);
      for (const c of splits) if (c.id === (e.id || openId)) x = Math.max(x, nameScore(c.J, c.Jm, c.r, v) && nameScore(c.J, c.Jm, c.r, v) + 14);
      if (x > s) s = x;
    }
    if (!s) continue;
    if (e.jk && !tys.includes('jk')) s -= 8; // a single housing estate comes after a microdistrict
    s += (e.id === openId && kind !== 'city' ? 8 : 0) + (kind === 'city' ? 8 : kind === 'dist' ? 4 : kind === 'street' ? 5 : 0) - CITIES.findIndex(c => c.id === e.id) * 0.05;
    if (tys.includes('dist') && kind === 'dist') s += 20;
    else if (e.twin) s -= 12; // «алматы» is first the city, then the district of Astana
    if ((tys.includes('mkr') || tys.includes('jk') || tys.includes('kv')) && kind === 'place') s += 20;
    if (tys.includes('st') && kind === 'street') s += 30;
    if (e.kind === 'obl') s += tys.includes('obl') ? 25 : e.free ? 0 : -30;
    s += kind === 'street' ? Math.min(3, e.len / 4000) : e.a && e.a.m ? Math.log10((e.a.m.nb || 0) + 1) * 0.5 : 0;
    const key = kind === 'city' ? 'c' + e.id : e, was = found.get(key);
    if (!was || was.s < s) found.set(key, { e, kind, s });
  }
  return [...found.values()].sort((a, b) => b.s - a.s).map(({ e, kind, s }) => (kind === 'street' ? { st: e, kind, s } : { a: kind === 'city' ? cityArea(e.id) : e.a, id: e.id, kind, s, obl: e.kind === 'obl' }))
    .filter(r => !o.not || !r.a || areaKey(r.a) !== o.not).slice(0, o.n || 8);
}
