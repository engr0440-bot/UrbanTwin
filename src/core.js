// ============ UrbanTwin 2 · core: utilities, state, cities, model, live data ============
const THREE = window.THREE;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, t) => a + (b - a) * t;
const easeIO = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOut = t => 1 - Math.pow(1 - t, 3);
function hstr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const mean = a => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); if (!s.length) return 0; const i = (s.length - 1) * p, f = Math.floor(i); return s[f] + (s[Math.min(f + 1, s.length - 1)] - s[f]) * (i - f); };
const num = v => (typeof v === 'number' && isFinite(v) ? v : null);
const reduceMotion = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
const isPhone = () => innerWidth < 760;

// ---------------- state ----------------
const W0 = { pm: 0.3, green: 0.2, lst: 0.2, transit: 0.15, dens: 0.15 };
const S = {
  lang: 'ru', role: null, city: 'almaty', lens: 'idx', sel: -1, hover: -1, tab: 'city',
  cmp: -1, w: { ...W0 }, cor: { x: 'green', y: 'lst' }, chat: [], aiMode: 'local', sheet: 'peek', chatOpen: false,
  rk: { k: 'idx', dir: 1 } // ranking sort: column and direction (1 = best first)
};
// interface languages: Kazakh (the state language) first; s is the short code on the language button
const LANGS = [{ k: 'kk', n: 'Қазақша', s: 'KZ' }, { k: 'ru', n: 'Русский', s: 'RU' }, { k: 'en', n: 'English', s: 'EN' }];
// a browser set to Kazakh opens the app in Kazakh on the first visit; otherwise the default (Russian) stays
const browserLang = list => ((list || []).some(l => /^kk(\b|-|_|$)/i.test(String(l))) ? 'kk' : null);
const L = (ru, en, kk) => (S.lang === 'en' ? en : S.lang === 'kk' ? (kk ?? ru) : ru);
// locale for numbers, dates and times. Kazakhstan writes them as Russia does (1 234,5 and 19.12.2026), and browsers
// lack Kazakh number data (Chromium formats kk-KZ as 1,234.5 and 2026-12-19), so Kazakh uses ru-RU here
const loc = () => (S.lang === 'en' ? 'en-GB' : 'ru-RU');
const NF = {};
const nf = (x, d = 1) => {
  if (x == null || !isFinite(x)) return '—';
  const k = S.lang + d;
  if (!NF[k]) NF[k] = new Intl.NumberFormat(S.lang === 'en' ? 'en-US' : loc(), { minimumFractionDigits: d, maximumFractionDigits: d });
  return NF[k].format(x).replace('-', '−');
};
const sg = (x, d = 1) => (x > 1e-9 ? '+' : x < -1e-9 ? '−' : '±') + nf(Math.abs(x), d);
const big = x => (x >= 1e6 ? nf(x / 1e6, 1) + L(' млн', 'M', ' млн') : x >= 1e4 ? nf(x / 1e3, 0) + L(' тыс.', 'k', ' мың') : nf(x, 0));

// ---------------- cities ----------------
const CITIES = [
  { id: 'astana', n: ['Астана', 'Astana', 'Астана'], lat: 51.1605, lon: 71.4704 },
  { id: 'almaty', n: ['Алматы', 'Almaty', 'Алматы'], lat: 43.2380, lon: 76.8829 },
  { id: 'shymkent', n: ['Шымкент', 'Shymkent', 'Шымкент'], lat: 42.3155, lon: 69.5869 },
  { id: 'karaganda', n: ['Караганда', 'Karaganda', 'Қарағанды'], lat: 49.8028, lon: 73.0876 },
  { id: 'aktobe', n: ['Актобе', 'Aktobe', 'Ақтөбе'], lat: 50.2797, lon: 57.2072 },
  { id: 'atyrau', n: ['Атырау', 'Atyrau', 'Атырау'], lat: 47.1067, lon: 51.9036 },
  { id: 'oskemen', n: ['Усть-Каменогорск', 'Oskemen', 'Өскемен'], lat: 49.9714, lon: 82.6059 }
];
const cityById = id => CITIES.find(c => c.id === id) || CITIES[0];
const cn = c => c.n[S.lang === 'en' ? 1 : S.lang === 'kk' ? 2 : 0];
// Kazakh names of the districts, by their Russian short name: official names of city districts (аудан), and for
// the informal zones the descriptive words translated and proper names kept
const KK_D = {
  'Есиль': 'Есіл', 'Нура': 'Нұра', 'Сарайшык': 'Сарайшық', 'Алматы': 'Алматы', 'Сарыарка': 'Сарыарқа', 'Байконур': 'Байқоңыр',
  'Бостандыкский': 'Бостандық', 'Наурызбайский': 'Наурызбай', 'Медеуский': 'Медеу', 'Ауэзовский': 'Әуезов', 'Алмалинский': 'Алмалы',
  'Алатауский': 'Алатау', 'Жетысуский': 'Жетісу', 'Турксибский': 'Түрксіб',
  'Аль-Фарабийский': 'Әл-Фараби', 'Туран': 'Тұран', 'Енбекшинский': 'Еңбекші', 'Каратауский': 'Қаратау', 'Абайский': 'Абай',
  'Центр': 'Орталық', 'Юго-Восток': 'Оңтүстік-Шығыс', 'Федоровка': 'Федоровка', 'Узенка': 'Узенка', 'Старый город': 'Ескі қала',
  'Майкудук': 'Майқұдық', 'Пришахтинск': 'Пришахтинск',
  'Жарык': 'Жарық', 'Авиагородок': 'Авиақалашық', 'Юго-Запад': 'Оңтүстік-Батыс', 'Жанаконыс': 'Жаңақоныс', 'Каргалинское': 'Қарғалы',
  'Жилгородок': 'Жилгородок', 'Есет батыр': 'Есет батыр',
  'Акжайык': 'Ақжайық', 'Сарыкамыс': 'Сарықамыс', 'Нурсая': 'Нұрсая', 'Береке': 'Береке', 'Бирлик': 'Бірлік',
  'Северная промзона': 'Солтүстік өнеркәсіп аймағы', 'Жулдыз': 'Жұлдыз',
  'Металлург': 'Металлург', 'Левый берег': 'Сол жағалау', 'Октябрьский': 'Октябрь', 'Защита': 'Защита', 'Новая Гавань': 'Жаңа Гавань', 'Ульба': 'Үлбі'
};
const kkName = d => KK_D[d.label || d.ru];
const enShort = s => String(s || '').replace(/\s+(district|audany|ауданы)$/i, '').replace(/^(district of|район)\s+/i, '').trim();
// full name (cards, narration) and short name (labels, lists); the owner's own zones keep their names
const dn = d => (S.lang === 'en' ? (d.en ? d.en : translit(d.ru)) : S.lang === 'kk' && kkName(d) ? kkName(d) + (/район/i.test(d.ru) ? ' ауданы' : '') : d.ru);
const dl = d => (S.lang === 'en' ? (d.en ? enShort(d.en) : translit(d.label || d.ru)) : (S.lang === 'kk' && kkName(d)) || d.label || d.ru);
const TR = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya', ә: 'a', ғ: 'g', қ: 'q', ң: 'n', ө: 'o', ұ: 'u', ү: 'u', һ: 'h', і: 'i' };
function translit(s) { return String(s || '').split('').map(ch => { const l = ch.toLowerCase(), t = TR[l]; if (t == null) return ch; return ch === l ? t : t.charAt(0).toUpperCase() + t.slice(1); }).join('').replace(/\s+район$/i, ' District').replace(/^район\s+/i, ''); }

// ---------------- metrics ----------------
// pm, lst — model estimates; green, transit, dens — measured on the OpenStreetMap map
const MK = ['pm', 'green', 'lst', 'transit', 'dens'];
const BAD = { pm: 1, green: 0, lst: 1, transit: 0, dens: 1 };
const MET = {
  pm: { n: () => L('Воздух', 'Air', 'Ауа'), full: () => L('PM2.5, среднегодовое', 'PM2.5, annual mean', 'PM2.5, жылдық орташа'), u: () => L('мкг/м³', 'µg/m³', 'мкг/м³'), d: 1, src: 'model' },
  green: { n: () => L('Зелень', 'Greenery', 'Жасыл желек'), full: () => L('Площадь с живой растительностью по снимку Landsat, лето 2025', 'Area with live vegetation, Landsat summer 2025', 'Landsat суреті бойынша тірі өсімдігі бар аумақ, 2025 жылдың жазы'), u: () => '%', d: 0, src: 'sat' },
  lst: { n: () => L('Жара', 'Heat', 'Ыстық'), full: () => L('Температура поверхности летом по Landsat, к среднему по городу', 'Summer surface temperature from Landsat vs city mean', 'Landsat бойынша жаздағы жер беті температурасы, қала орташасымен салыстырғанда'), u: () => '°C', d: 1, src: 'sat', rel: true },
  transit: { n: () => L('Транспорт', 'Transit', 'Көлік'), full: () => L('Застройка в 400 м от остановки, %', 'Buildings within 400 m of a stop, %', 'Аялдамадан 400 м радиустағы құрылыс, %'), u: () => '%', d: 0, src: 'osm' },
  dens: { n: () => L('Застройка', 'Built-up', 'Құрылыс'), full: () => L('Площадь под зданиями, %', 'Land covered by buildings, %', 'Ғимараттар алып жатқан аумақ, %'), u: () => '%', d: 0, src: 'osm' }
};
const fmv = (k, v) => (MET[k].rel ? sg(v, MET[k].d) : nf(v, MET[k].d)) + (MET[k].u() ? (MET[k].u() === '%' ? '%' : ' ' + MET[k].u()) : '');
const WHO = 5;
const KZ_PM = 23.4; // IQAir 2025, national annual mean

// lenses: one data layer at a time
const LENS = [
  { k: 'idx', n: () => L('Комфорт', 'Comfort', 'Жайлылық') },
  { k: 'pm', n: () => L('Воздух', 'Air', 'Ауа') },
  { k: 'lst', n: () => L('Жара', 'Heat', 'Ыстық') },
  { k: 'green', n: () => L('Зелень', 'Green', 'Жасыл') },
  { k: 'transit', n: () => L('Транспорт', 'Transit', 'Көлік') }
];
// colour ramps: t in [0,1]
const RAMP = {
  idx: [[0, '#C9542F'], [0.5, '#E6E1D3'], [1, '#1F8A8C']],
  pm: [[0, '#EFE7D6'], [0.5, '#D39A5A'], [1, '#8C3524']],
  lst: [[0, '#3F7FC4'], [0.5, '#E7E3DA'], [1, '#D2462A']],
  green: [[0, '#ECEADD'], [0.5, '#9EC487'], [1, '#2C7A4B']],
  transit: [[0, '#ECEDEE'], [0.5, '#93B4DB'], [1, '#2B57A3']]
};
// the interface's ink, for text and digits placed on data colours
const INK = '#0F2A38';
const hex2 = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const rgb2hex = a => '#' + a.map(v => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('');
// WCAG contrast ratio of two #RRGGBB colours
function contrast(a, b) {
  const lum = h => { const [r, g, bl] = hex2(h).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * bl; };
  const x = lum(a), y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
// the same hue, darkened until it reads on `bg` with at least `min` contrast (for numbers printed in a lens colour)
function inkFor(hex, bg = '#FFFFFF', min = 4.5) {
  let c = hex2(hex);
  for (let k = 0; k < 60 && contrast(rgb2hex(c), bg) < min; k++) c = c.map(v => v * 0.93);
  return rgb2hex(c);
}
function ramp(stops, t) {
  t = clamp(t, 0, 1);
  for (let i = 1; i < stops.length; i++) if (t <= stops[i][0]) { const [a, ca] = stops[i - 1], [b, cb] = stops[i], u = (t - a) / (b - a || 1), A = hex2(ca), B = hex2(cb); return rgb2hex(A.map((x, j) => x + (B[j] - x) * u)); }
  return stops[stops.length - 1][1];
}

// ---------------- model ----------------
let CITY = null; // { id, cfg, meta, ds:[...], bounds, ... }
const CUSTOM = {}; // cityId -> { rows, file } (CSV values) / { zones, file } (GeoJSON)

// district values: greenery and heat measured by satellite, transit and built-up land measured on the map, air modelled
function deriveDistricts(raw, cu, C) {
  const ds = raw.map((r, i) => {
    const m = r.m || {};
    return { i, ru: r.ru, en: r.en, label: r.label || r.ru, kk: r.kk || '', rings: r.rings, polys: r.polys, cen: r.cen, area: m.area, m,
      green: m.veg != null ? m.veg : m.parks != null ? m.parks : m.green || 0, transit: m.cover || 0, dens: m.built || 0, priv: m.priv || 0, ind: m.ind || 0, water: m.water || 0, lstAbs: m.lst };
  });
  const mB = mean(ds.map(d => d.dens)), mG = mean(ds.map(d => d.green)), mI = mean(ds.map(d => d.ind)), mW = mean(ds.map(d => d.water));
  const hasL = ds.length && ds.every(d => d.lstAbs != null);
  const cityL = hasL ? (C && C.meta && C.meta.sat && C.meta.sat.city && C.meta.sat.city.lst != null ? C.meta.sat.city.lst : mean(ds.map(d => d.lstAbs))) : null;
  // PM2.5: coal-heated private houses and industry raise local concentrations; the city mean is anchored to the national annual mean
  const f = ds.map(d => 1 + 0.9 * d.priv / 100 + 0.6 * d.ind / 100 + 0.006 * (d.dens - mB));
  const mf = mean(f) || 1;
  ds.forEach((d, i) => {
    d.pm = KZ_PM * f[i] / mf;
    d.lst = hasL ? d.lstAbs - cityL : 0.1 * (d.dens - mB) - 0.08 * (d.green - mG) + 0.05 * (d.ind - mI) - 0.04 * (d.water - mW);
    d.src = { pm: 'model', lst: hasL ? 'sat' : 'model', green: d.m.veg != null ? 'sat' : 'osm', transit: 'osm', dens: 'osm' };
  });
  if (cu && cu.rows) {
    let hit = 0;
    cu.rows.forEach(row => {
      const d = matchDistrict(ds, row.name);
      if (!d) return;
      hit++;
      MK.forEach(k => { if (row[k] != null && isFinite(row[k])) { d[k] = row[k]; d.src[k] = 'csv'; } });
    });
    if (ds.some(d => d.src.lst === 'csv')) { const ml = mean(ds.filter(d => d.src.lst === 'csv').map(d => d.lst)); ds.forEach(d => { if (d.src.lst === 'csv') d.lst -= ml; }); }
    cu.hit = hit;
  }
  ds.lstMean = cityL;
  return ds;
}
const normName = s => String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/\s*(район|ауданы|district|r-n|р-н)\s*/g, ' ').replace(/[^a-zа-яәғқңөұүһі0-9]+/g, ' ').trim();
function matchDistrict(ds, name) {
  const n = normName(name);
  if (!n) return null;
  return ds.find(d => normName(d.ru) === n || normName(d.en) === n || normName(d.label) === n)
    || ds.find(d => normName(d.ru).includes(n) || n.includes(normName(d.label)) || (d.en && (normName(d.en).includes(n) || n.includes(normName(enShort(d.en))))))
    || null;
}
function boundsOf(ds) { const B = {}; MK.forEach(k => { const v = ds.map(d => d[k]); B[k] = [Math.min(...v), Math.max(...v)]; }); return B; }
function norm(k, v, B) { const [lo, hi] = B[k]; let x = hi - lo > 1e-9 ? (v - lo) / (hi - lo) : 0.5; x = clamp(x, 0, 1); return BAD[k] ? 1 - x : x; }
function comfort(d, w = S.w, B = CITY.bounds) { let s = 0, t = 0; MK.forEach(k => { s += w[k] * norm(k, d[k], B); t += w[k]; }); return (100 * s) / (t || 1); }
function rankOf(i) { const c = CITY.ds.map(d => d.idx); return 1 + c.filter(v => v > c[i] + 1e-9).length; }
function refreshIndex() { CITY.ds.forEach(d => { d.idx = comfort(d); }); }
const verdict = c => (c >= 66 ? L('высокий', 'high', 'жоғары') : c >= 40 ? L('средний', 'medium', 'орташа') : L('низкий', 'low', 'төмен'));

// lens value & colour for a district
// the comfort colours run from the city's lowest index to its highest, as the legend says; at least 20 points wide,
// so that near-equal districts are not painted as opposites
function idxSpan() {
  const v = CITY.ds.map(d => d.idx), lo = Math.min(...v), hi = Math.max(...v), pad = Math.max(0, 20 - (hi - lo)) / 2;
  return [lo - pad, hi + pad];
}
function lensVal(k, d) { return k === 'idx' ? d.idx : d[k]; }
function lensT(k, d) {
  const [lo, hi] = k === 'idx' ? idxSpan() : CITY.bounds[k];
  if (k === 'lst') { const a = Math.max(Math.abs(lo), Math.abs(hi), 0.5); return 0.5 + d.lst / (2 * a); }
  return hi - lo > 1e-9 ? (d[k] - lo) / (hi - lo) : 0.5;
}
const lensHex = (k, d) => ramp(RAMP[k], lensT(k, d));
const lensFmt = (k, v) => (k === 'idx' ? nf(v, 0) : fmv(k, v));
const lensGood = k => (k === 'idx' ? 1 : BAD[k] ? -1 : 1);

// diagnosis rules (paper, Table 2)
const THR = { smog: 15, heat: 2 };
const PROB = {
  smog: { n: s => (s > 1 ? L('Сильный смог', 'Severe smog', 'Күшті смог') : L('Смог', 'Smog', 'Смог')), m: () => L('газификация частного сектора, контроль котельных, зелёные барьеры', 'gasify private housing, control boilers, green barriers', 'жеке секторды газдандыру, қазандықтарды бақылау, жасыл тосқауылдар'), rule: () => L('PM2.5 выше 75-го перцентиля по городу или > 15 мкг/м³', 'PM2.5 above the city P75 or > 15 µg/m³', 'PM2.5 қаладағы 75-перцентильден жоғары немесе > 15 мкг/м³') },
  green: { n: () => L('Мало зелени', 'Green deficit', 'Жасыл желек аз'), m: () => L('скверы, уличные деревья, озеленение дворов', 'pocket parks, street trees, courtyard greening', 'скверлер, көше ағаштары, аулаларды көгалдандыру'), rule: () => L('зелень ниже 25-го перцентиля', 'greenery below P25', 'жасыл желек 25-перцентильден төмен') },
  heat: { n: () => L('Остров тепла', 'Heat island', 'Жылу аралы'), m: () => L('деревья с плотной кроной, светлые покрытия, вода', 'dense-crown trees, light surfaces, water', 'қалың жапырақты ағаштар, ашық түсті жабындар, су'), rule: () => L('поверхность теплее среднего по городу на 2 °C и более', 'surface ≥ 2 °C above the city mean', 'жер беті қала орташасынан 2 °C және одан да көп жылы') },
  transit: { n: () => L('Слабый транспорт', 'Weak transit', 'Көлік әлсіз'), m: () => L('новые остановки, выделенные полосы', 'new stops, bus lanes', 'жаңа аялдамалар, бөлінген жолақтар'), rule: () => L('охват остановками ниже 25-го перцентиля', 'stop coverage below P25', 'аялдамалармен қамту 25-перцентильден төмен') },
  dens: { n: () => L('Плотная застройка', 'Dense build-up', 'Тығыз құрылыс'), m: () => L('озеленение кровель и фасадов, без уплотнения', 'green roofs and façades, no infill', 'шатырлар мен қасбеттерді көгалдандыру, тығыздаусыз'), rule: () => L('застройка выше 75-го перцентиля при зелени ниже медианы', 'built-up above P75 with greenery below median', 'құрылыс 75-перцентильден жоғары, ал жасыл желек медианадан төмен') }
};
function diagnose(d) {
  const A = CITY.ds, q = (k, p) => pct(A.map(x => x[k]), p), out = [];
  if (d.pm > q('pm', 0.75) + 1e-9) out.push({ k: 'smog', s: 2 }); else if (d.pm > THR.smog) out.push({ k: 'smog', s: 1 });
  if (d.green < q('green', 0.25) - 1e-9) out.push({ k: 'green', s: 1 });
  if (d.lst >= THR.heat) out.push({ k: 'heat', s: 2 });
  if (d.transit < q('transit', 0.25) - 1e-9) out.push({ k: 'transit', s: 1 });
  if (d.dens > q('dens', 0.75) + 1e-9 && d.green < q('green', 0.5)) out.push({ k: 'dens', s: 1 });
  return out;
}

// measures and their estimated effect on the index (paper §3.4 coefficients)
const K = { kT: 0.08, kG: 0.05, ktr: 0.03, roof: 0.02, gas: 0.2 };
function applyMeasure(d, sc) {
  const G = clamp(d.green + (sc.dG || 0), 0, 100), dG = G - d.green, T = clamp(d.transit + (sc.dT || 0), 0, 100), dT = T - d.transit;
  let lst = d.lst - K.kT * dG, pm = d.pm - K.kG * dG - K.ktr * dT;
  if (sc.roofs) lst -= K.roof * d.dens;
  if (sc.gas) pm *= 1 - K.gas * clamp(d.priv / 60, 0.25, 1);
  return { ...d, green: G, transit: T, lst, pm: Math.max(1, pm) };
}
const MEAS = [
  { id: 'gas', n: () => L('Перевести частные дома с угля на газ', 'Switch private houses from coal to gas', 'Жеке үйлерді көмірден газға көшіру'), sc: { gas: true } },
  { id: 'g10', n: () => L('Добавить 10% зелени: скверы и деревья', 'Add 10% greenery: pocket parks and trees', 'Жасыл желекті 10%-ға көбейту: скверлер мен ағаштар'), sc: { dG: 10 } },
  { id: 't10', n: () => L('Довести остановки до +10% застройки', 'Bring stops within reach of +10% of buildings', 'Аялдамаларды құрылыстың тағы 10%-ына жеткізу'), sc: { dT: 10 } },
  { id: 'roof', n: () => L('Светлые и зелёные кровли', 'Cool and green roofs', 'Ашық түсті және жасыл шатырлар'), sc: { roofs: true } }
];
function rankMeasures(i) {
  const d = CITY.ds[i], c0 = comfort(d);
  return MEAS.map(m => { const s = applyMeasure(d, m.sc); return { m, g: comfort(s) - c0, dl: s.lst - d.lst, dp: s.pm - d.pm }; }).sort((a, b) => b.g - a.g);
}

// statistics
function pearson(x, y) {
  const n = x.length, mx = mean(x), my = mean(y); let sxy = 0, sx = 0, sy = 0;
  for (let i = 0; i < n; i++) { const a = x[i] - mx, b = y[i] - my; sxy += a * b; sx += a * a; sy += b * b; }
  const r = sx && sy ? sxy / Math.sqrt(sx * sy) : 0, slope = sx ? sxy / sx : 0;
  return { r, n, slope, icpt: my - slope * mx };
}
function lgamma(x) { const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5]; let y = x, t = x + 5.5; t -= (x + 0.5) * Math.log(t); let s = 1.000000000190015; for (const v of c) s += v / ++y; return -t + Math.log((2.5066282746310005 * s) / x); }
function betacf(a, b, x) {
  const qab = a + b, qap = a + 1, qam = a - 1; let c = 1, d = 1 - (qab * x) / qap; if (Math.abs(d) < 1e-30) d = 1e-30; d = 1 / d; let h = d;
  for (let m = 1; m <= 200; m++) {
    const m2 = 2 * m; let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d; if (Math.abs(d) < 1e-30) d = 1e-30; c = 1 + aa / c; if (Math.abs(c) < 1e-30) c = 1e-30; d = 1 / d; h *= d * c;
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d; if (Math.abs(d) < 1e-30) d = 1e-30; c = 1 + aa / c; if (Math.abs(c) < 1e-30) c = 1e-30; d = 1 / d;
    const del = d * c; h *= del; if (Math.abs(del - 1) < 3e-7) break;
  }
  return h;
}
function ibeta(x, a, b) { if (x <= 0) return 0; if (x >= 1) return 1; const bt = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x)); return x < (a + 1) / (a + b + 2) ? (bt * betacf(a, b, x)) / a : 1 - (bt * betacf(b, a, 1 - x)) / b; }
const tPval = (t, df) => ibeta(df / (df + t * t), df / 2, 0.5);
function corrStat(kx, ky) {
  const A = CITY.ds, x = A.map(d => d[kx]), y = A.map(d => d[ky]), c = pearson(x, y), n = c.n;
  let lo = NaN, hi = NaN, p = NaN;
  if (n > 3) { const z = Math.atanh(clamp(c.r, -0.9999, 0.9999)), se = 1 / Math.sqrt(n - 3); lo = Math.tanh(z - 1.96 * se); hi = Math.tanh(z + 1.96 * se); }
  if (n > 2) { const t = c.r * Math.sqrt((n - 2) / Math.max(1e-12, 1 - c.r * c.r)); p = tPval(t, n - 2); }
  return { ...c, lo, hi, p, x, y };
}
function ranksDesc(v) {
  const idx = v.map((_, i) => i).sort((a, b) => v[b] - v[a]), r = Array(v.length);
  for (let k = 0; k < idx.length;) { let j = k; while (j + 1 < idx.length && Math.abs(v[idx[j + 1]] - v[idx[k]]) < 1e-9) j++; const avg = (k + j) / 2 + 1; for (let m = k; m <= j; m++) r[idx[m]] = avg; k = j + 1; }
  return r;
}
const spearman = (a, b) => pearson(ranksDesc(a), ranksDesc(b)).r;
const rStrength = r => { const a = Math.abs(r); return a >= 0.7 ? L('сильная', 'strong', 'күшті') : a >= 0.4 ? L('умеренная', 'moderate', 'орташа') : a >= 0.2 ? L('слабая', 'weak', 'әлсіз') : L('нет заметной', 'no clear', 'айқын емес'); };

// Claude runs the page with window.claude; on the website (GitHub Pages) there is none
const inClaude = () => !!(window.claude && typeof window.claude.use === 'function');

// ---------------- LIVE: Open-Meteo, on the website only (inside Claude the page may not reach other sites) ----------------
const LIVE = { st: 'idle', c: {}, t: null };
const LKEY = 'urbantwin2.live';
async function getJSON(u) {
  const ac = new AbortController(), tm = setTimeout(() => ac.abort(), 8000);
  try { const r = await fetch(u, { signal: ac.signal }); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.json(); } finally { clearTimeout(tm); }
}
async function loadLive(done) {
  LIVE.st = 'loading';
  // now, and the week ahead for the day's brief (brief.js builds both requests, also for the service worker)
  const [wu, au] = forecastURLs(CITIES.map(c => c.lat), CITIES.map(c => c.lon));
  try {
    const [a, w] = await Promise.all([getJSON(au), getJSON(wu)]);
    const A = Array.isArray(a) ? a : [a], X = Array.isArray(w) ? w : [w];
    CITIES.forEach((c, i) => {
      const q = (A[i] && A[i].current) || {}, x = (X[i] && X[i].current) || {};
      LIVE.c[c.id] = { pm: num(q.pm2_5), aqi: num(q.us_aqi), t: num(x.temperature_2m), ws: num(x.wind_speed_10m), wd: num(x.wind_direction_10m), time: String(q.time || x.time || '').slice(0, 16), days: forecastDays(X[i], A[i]) };
    });
    if (!CITIES.some(c => LIVE.c[c.id].pm != null)) throw new Error('empty');
    LIVE.st = 'live'; LIVE.t = Date.now();
    try { localStorage.setItem(LKEY, JSON.stringify({ t: LIVE.t, c: LIVE.c })); } catch (e) { /* storage unavailable */ }
  } catch (e) {
    let cache = null;
    try { cache = JSON.parse(localStorage.getItem(LKEY) || 'null'); } catch (_) { cache = null; }
    if (cache && cache.c && Date.now() - cache.t < 36e5 * 6) { LIVE.c = cache.c; LIVE.t = cache.t; LIVE.st = 'cache'; } else { LIVE.c = {}; LIVE.st = 'off'; }
  }
  done && done();
}
const liveOf = id => (LIVE.st === 'live' || LIVE.st === 'cache' ? LIVE.c[id] || null : null);
// where the wind blows from, in words: a lone letter after the speed read as a figure ("3 м/с З")
const WIND = { ru: ['северный', 'северо-восточный', 'восточный', 'юго-восточный', 'южный', 'юго-западный', 'западный', 'северо-западный'],
  en: ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'],
  kk: ['солтүстік', 'солтүстік-шығыс', 'шығыс', 'оңтүстік-шығыс', 'оңтүстік', 'оңтүстік-батыс', 'батыс', 'солтүстік-батыс'] };
const windName = deg => (deg == null ? '' : (WIND[S.lang] || WIND.ru)[Math.round((((deg % 360) + 360) % 360) / 45) % 8]);
const windSay = (deg, v) => { const w = windName(deg), n = nf(v, 0); return w ? L(`ветер ${w}, ${n} м/с`, `${w} wind, ${n} m/s`, `${w} желі, ${n} м/с`) : L(`ветер ${n} м/с`, `wind ${n} m/s`, `жел ${n} м/с`); };
function liveHTML() {
  const lv = liveOf(S.city);
  if (!lv || lv.pm == null) return '';
  const k = S.lens, avg = CITY && CITY.ds.length ? mean(CITY.ds.map(d => d.pm)) : null;
  const note = k === 'pm' && avg != null
    ? L(`Это весь город прямо сейчас. Карта показывает оценку за год по районам: в среднем ${nf(avg, 1)} мкг/м³.`, `This is the whole city right now. The map shows a yearly estimate by district: ${nf(avg, 1)} µg/m³ on average.`, `Бұл — қазір бүкіл қала. Картада аудандар бойынша жылдық баға: орташа ${nf(avg, 1)} мкг/м³.`)
    : k === 'lst' ? L('Это температура воздуха сейчас. Карта показывает другое: как нагревается поверхность в жаркие дни лета 2025 — где в городе жарче, а где прохладнее, а не погоду.', 'This is the air temperature now. The map shows something else: how hot the ground gets on hot days of summer 2025 — where the city runs hotter or cooler, not the weather.', 'Бұл — қазір ауа температурасы. Картада басқа нәрсе: 2025 жылғы жаздың ыстық күндері жер беті қалай қызады — қаланың қай жері ыстық, қай жері салқын, ауа райы емес.')
    : L('Это погода сейчас. Карта показывает данные спутника и карты города, а не погоду.', 'This is the weather now. The map shows satellite and map data, not the weather.', 'Бұл — қазіргі ауа райы. Картада ауа райы емес, серік пен қала картасының деректері.');
  return `<section class="live" id="today"><h2>${L('Погода сейчас', 'Weather now', 'Қазіргі ауа райы')} <i class="tag live">LIVE</i></h2>
    <div class="kpis">${lv.t != null ? `<div><b>${nf(lv.t, 0)}°</b><span>${L('воздух', 'air', 'ауа')}${lv.ws != null ? `<br>${windSay(lv.wd, lv.ws)}` : ''}</span></div>` : ''}<div class="a${pmBand(lv.pm)}"><b>${nf(lv.pm, 0)}</b><span>PM2.5, ${MET.pm.u()}<br>${whoDay(lv.pm)}</span></div></div>
    ${dayHTML(lv)}
    <p class="hint">${note}</p>
    <p class="src">Open-Meteo, CAMS ${L('(модель атмосферы, ~40 км)', '(atmospheric model, ~40 km)', '(атмосфера моделі, ~40 км)')}, <time datetime="${esc(lv.time)}">${esc(lv.time.replace('T', ' '))}</time></p></section>`;
}
// how a PM2.5 reading compares with the WHO daily guideline, in words; and its band: 0 within it … 3 very polluted
const pmBand = v => (v <= BRIEF_WHO ? 0 : v <= 35 ? 1 : v <= 55 ? 2 : 3);
const whoDay = v => (v <= BRIEF_WHO ? L('в пределах суточной нормы ВОЗ', 'within the WHO daily guideline', 'ДДСҰ тәуліктік нормасы шегінде')
  : L(`в ${nf(v / BRIEF_WHO, 1)} раза выше суточной нормы ВОЗ`, `${nf(v / BRIEF_WHO, 1)}× the WHO daily guideline`, `ДДСҰ тәуліктік нормасынан ${nf(v / BRIEF_WHO, 1)} есе жоғары`));
// the masthead's line under the city name: the weather and air now where they are known, otherwise the city in figures
function nowHTML() {
  const lv = liveOf(S.city), C = CITY && CITY.id === S.city ? CITY.C : null;
  if (lv && lv.pm != null) {
    const d = todayOf(lv.days), sky = d && bOk(d.code) ? wmoText(d.code, S.lang) : '';
    return `<button type="button" data-act="today" aria-label="${L('Погода и воздух сейчас, подробнее', 'Weather and air now, details', 'Қазіргі ауа райы мен ауа, толығырақ')}">${lv.t != null ? `<b>${nf(lv.t, 0)}°</b>` : ''}${sky ? `<span>${esc(sky)}</span>` : ''}<b class="aq a${pmBand(lv.pm)}">PM2.5 ${nf(lv.pm, 0)}</b><span class="wh">${lv.pm > BRIEF_WHO ? L(`в ${nf(lv.pm / BRIEF_WHO, 1)} раза выше нормы`, `${nf(lv.pm / BRIEF_WHO, 1)}× the guideline`, `нормадан ${nf(lv.pm / BRIEF_WHO, 1)} есе жоғары`) : L('в пределах нормы', 'within the guideline', 'норма шегінде')}</span></button>`;
  }
  if (!C) return '';
  const n = CITY.ds.length, c = C.meta.counts;
  return `<p>${L(`${n} ${CITY.zones ? plural(n, 'зона', 'зоны', 'зон') : plural(n, 'район', 'района', 'районов')}, ${big(c.buildings)} зданий, ${nf(c.roads_km, 0)} км улиц`, `${n} ${CITY.zones ? 'zones' : 'districts'}, ${big(c.buildings)} buildings, ${nf(c.roads_km, 0)} km of streets`, `${n} ${CITY.zones ? 'аймақ' : 'аудан'}, ${big(c.buildings)} ғимарат, ${nf(c.roads_km, 0)} км көше`)}</p>`;
}
// today's forecast in one line, with up to two tips, and the button for the morning brief
function dayHTML(lv) {
  const d = todayOf(lv.days);
  if (!d) return '';
  const b = dayBrief(d, S.lang);
  return `<div class="day ${b.level}"><p><b>${L('Сегодня', 'Today', 'Бүгін')}</b> ${esc(b.line)}</p>${b.advice.length ? `<ul>${b.advice.map(a => `<li>${esc(a)}</li>`).join('')}</ul>` : ''}
    <button type="button" class="btn" data-act="morning">${ico('bell')}${L('Сводка каждое утро', 'A brief every morning', 'Күн сайын таңғы шолу')}</button></div>`;
}

// ---------------- air right now: on request Claude finds a fresh PM2.5 reading on the web ----------------
// (inside Claude the page itself may not reach other sites, so there live data comes only through Claude's web search)
const AIR = {};
let AIRWS = false;
const AIRBAND = v => (v <= 15 ? 0 : v <= 35 ? 1 : v <= 55 ? 2 : 3); // WHO 24-hour guideline is 15 µg/m³
const hostOf = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return String(u); } };
function airParse(text) {
  const m = String(text || '').match(/\{[\s\S]*\}/);
  if (!m) return null;
  try {
    const j = JSON.parse(m[0]), pm = num(j.pm25), note = String(j.note || '').slice(0, 280);
    if (pm != null && pm > 0 && pm < 1000) return { pm, aqi: num(j.aqi), time: String(j.time || '').slice(0, 60), place: String(j.station || '').slice(0, 80), note };
    return note ? { note } : null;
  } catch (e) { return null; }
}
async function airNow() {
  if (!SAMPLE || !AIRWS) return;
  const id = S.city, cfg = cityById(id), a = (AIR[id] = { st: 'loading' });
  renderAir();
  const prompt = `Find the most recent measured PM2.5 concentration for ${cfg.n[1]} (${cfg.n[0]}), Kazakhstan: a reading from today or the last 24 hours from a monitoring network such as IQAir, AQICN/WAQI, Kazhydromet or OpenAQ. Reply with one JSON object and nothing else: {"pm25": number or null, "aqi": number or null, "time": "local date and time of the reading", "station": "station or area name", "note": "one short sentence in ${S.lang === 'en' ? 'English' : S.lang === 'kk' ? 'Kazakh (Cyrillic script)' : 'Russian'} comparing the reading with the WHO 24-hour guideline of 15 µg/m³"}. If there is no reading from the last 48 hours, set pm25 to null and say so in note.`;
  try {
    const r = (await SAMPLE(prompt, { webSearch: true, modelTier: 'default', cache: false })) || {};
    const v = airParse(r.text) || { note: String(r.text || '').replace(/\s+/g, ' ').trim().slice(0, 400) };
    Object.assign(a, { st: 'ok', at: Date.now(), src: (r.sources || []).filter(x => x && typeof x.url === 'string' && /^https:\/\//i.test(x.url)).slice(0, 3) }, v);
  } catch (e) {
    const code = e && e.code;
    if (code === 'not_granted') { AIRWS = false; delete AIR[id]; }
    else Object.assign(a, { st: 'err', msg: code === 'rate_limited' ? L('Слишком много запросов. Попробуйте через минуту.', 'Too many requests. Try again in a minute.', 'Сұраныс тым көп. Бір минуттан кейін қайталаңыз.') : L('Не удалось найти данные. Попробуйте позже.', 'Could not find the data. Try again later.', 'Деректер табылмады. Кейінірек қайталаңыз.') });
  }
  if (S.city === id) renderAir();
}
function airHTML() {
  if (!SAMPLE || !AIRWS) return '';
  const a = AIR[S.city], band = ['good', 'mid', 'bad', 'vbad'];
  let body;
  if (!a) body = `<p class="hint">${L('Claude найдёт в интернете последнее измерение PM2.5 в городе и покажет, откуда оно.', 'Claude will look up the latest PM2.5 reading for the city on the web and show where it comes from.', 'Claude интернеттен қаладағы PM2.5-тің соңғы өлшемін тауып, оның қайдан алынғанын көрсетеді.')}</p><button type="button" class="btn" data-act="airnow">${ico('search')}${L('Узнать воздух сейчас', 'Check the air now', 'Ауаны қазір білу')}</button>`;
  else if (a.st === 'loading') body = `<p class="airl" role="status"><i></i>${L('Claude ищет свежие данные…', 'Claude is searching for fresh data…', 'Claude жаңа деректерді іздеуде…')}</p>`;
  else if (a.st === 'err') body = `<p class="warn">${esc(a.msg)}</p><button type="button" class="btn" data-act="airnow">${ico('reset')}${L('Повторить', 'Try again', 'Қайталау')}</button>`;
  else body = `${a.pm != null ? `<div class="airv ${band[AIRBAND(a.pm)]}"><b>${nf(a.pm, a.pm < 10 ? 1 : 0)}</b><span>PM2.5, ${MET.pm.u()}${a.place || a.time ? `<br>${esc([a.place, a.time].filter(Boolean).join(', '))}` : ''}</span></div>` : ''}
    ${a.note ? `<p class="airn">${esc(a.note)}</p>` : ''}
    ${a.src && a.src.length ? `<p class="src">${L('Источники', 'Sources', 'Дереккөздер')}: ${a.src.map(x => `<a class="lnk" href="${esc(x.url)}" target="_blank" rel="noopener">${esc(String(x.title || hostOf(x.url)).slice(0, 60))}</a>`).join(', ')}</p>` : ''}
    <p class="src">${L('Найдено Claude в интернете', 'Found on the web by Claude', 'Claude интернеттен тапты')}, ${new Date(a.at).toLocaleTimeString(loc(), { hour: '2-digit', minute: '2-digit' })}. <button type="button" class="lnk" data-act="airnow">${L('Обновить', 'Refresh', 'Жаңарту')}</button></p>`;
  return `<section id="air"><h2>${L('Воздух сейчас', 'Air right now', 'Ауа қазір')}</h2>${body}</section>`;
}
function renderAir() { const el = $('#air'), h = airHTML(); if (el) { if (h) el.outerHTML = h; else el.remove(); } }

// ---------------- uploads ----------------
function parseCSV(text) {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter(l => l.trim());
  if (lines.length < 2) throw new Error(L('В файле нет строк с данными', 'The file has no data rows', 'Файлда деректері бар жол жоқ'));
  const delim = (lines[0].match(/;/g) || []).length > (lines[0].match(/,/g) || []).length ? ';' : lines[0].includes('\t') ? '\t' : ',';
  const head = lines[0].split(delim).map(h => h.trim().toLowerCase().replace(/["']/g, ''));
  const find = re => head.findIndex(h => re.test(h));
  const ix = { name: find(/^(name|district|район|название|name_ru)$/), pm: find(/^(pm25|pm2\.5|pm2_5|pm)$/), green: find(/^(green|g|озеленение|зелень|greenery)$/), lst: find(/^(lst|temp|температура|жара|t_surface)$/), transit: find(/^(transit|транспорт)$/), dens: find(/^(density|dens|застройка|плотность)$/) };
  if (ix.name < 0) throw new Error(L('Нужен столбец name с названием района', 'A name column with the district name is required', 'Аудан атауы бар name бағаны қажет'));
  if (MK.every(k => ix[k] < 0)) throw new Error(L('Нет ни одного столбца с показателями: pm25, green, lst, transit, density', 'No metric columns found: pm25, green, lst, transit, density', 'Көрсеткіштері бар бірде-бір баған жоқ: pm25, green, lst, transit, density'));
  const rows = [];
  for (const ln of lines.slice(1)) {
    const c = ln.split(delim).map(x => x.trim().replace(/^"|"$/g, ''));
    const g = k => { if (ix[k] < 0) return null; const v = parseFloat(String(c[ix[k]] ?? '').replace(',', '.')); return isFinite(v) ? v : null; };
    const r = { name: (c[ix.name] || '').slice(0, 60) };
    MK.forEach(k => { r[k] = g(k); });
    if (r.name) rows.push(r);
  }
  if (!rows.length) throw new Error(L('Не нашлось строк с названием района', 'No rows with a district name', 'Аудан атауы бар жолдар табылмады'));
  return rows.slice(0, 64);
}
function parseGeoJSON(text, meta) {
  const j = JSON.parse(text);
  const feats = (j.type === 'FeatureCollection' ? j.features : j.type === 'Feature' ? [j] : []).filter(f => f && f.geometry && /Polygon/.test(f.geometry.type));
  if (!feats.length) throw new Error(L('В GeoJSON нет полигонов', 'No polygons in the GeoJSON', 'GeoJSON-да полигондар жоқ'));
  const P = (lon, lat) => [(lon - meta.lon) * meta.kx, -(lat - meta.lat) * meta.kz];
  return feats.slice(0, 40).map((f, i) => {
    const g = f.geometry, polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
    const rings = [];
    polys.forEach(pg => pg.forEach((ring, k) => { if (ring && ring.length >= 4) rings.push({ hole: k > 0, pts: ring.map(p => P(p[0], p[1])) }); }));
    const p = f.properties || {}, pick = (...ks) => { for (const k of ks) if (p[k] != null && p[k] !== '') return p[k]; return null; };
    const v = k => { const x = parseFloat(String(k ?? '').replace(',', '.')); return isFinite(x) ? x : null; };
    return { name: String(pick('name', 'NAME', 'name_ru', 'name:ru', 'district', 'район', 'title') || L('Зона ', 'Zone ', 'Аймақ ') + (i + 1)).slice(0, 60), rings,
      vals: { pm: v(pick('pm25', 'pm2_5', 'PM2.5', 'pm')), green: v(pick('green', 'greenery')), lst: v(pick('lst', 'temp')), transit: v(pick('transit')), dens: v(pick('density', 'dens')) } };
  });
}
