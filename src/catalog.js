// ============ catalogue: every district and microdistrict of the country, without opening its city ============
// data/kz.json: the oblast map and the figures of every district, loaded once the first city stands; data/places.json: the
// microdistricts (a 600 m circle each). Both go through the same functions as the open city, so the figures are the same.
//
// An area is anything a person can name: { kind: 'dist' | 'place' | 'city', city, ru, en, kk, label, cen: [x, z] in metres,
// the figures of figuresOf() and modelFigures(), H: the city it belongs to { id, ds, bounds, … } }. Its key is a string
// ('almaty-medeu', 'almaty-mkr.samal-2', 'almaty'): links and saved choices hold keys, areaOf() finds the area again.
const KZ = { st: 'idle', p: null, pp: null, map: null, c: {}, placed: false, scale: null };

// ---------------- keys ----------------
const slugOf = d => translit((d.kind !== 'place' && d.en) || d.label || d.ru).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
// ASCII names, unique within the list; none ends with a layer name, so links parse one way
function slugsOf(list) {
  if (list.slugs) return list.slugs;
  const used = new Set();
  return (list.slugs = list.map((d, i) => {
    let b = slugOf(d) || 'd' + (i + 1);
    if (LENS.some(l => b === l.k || b.endsWith('-' + l.k))) b += '-z';
    let x = b, n = 1;
    while (used.has(x)) x = b + '-' + ++n;
    used.add(x);
    return x;
  }));
}
function areaKey(a) {
  if (!a) return '';
  if (a.kind === 'city') return a.city;
  const list = a.kind === 'place' ? a.H.places : a.H.ds;
  return a.city + '-' + (a.kind === 'place' ? 'mkr.' : '') + slugsOf(list)[a.i];
}
// the open city's own figures first (a file of the owner's values may have changed them), then the catalogue
function areaOf(key) {
  const k = String(key || ''), at = k.indexOf('-'), id = at < 0 ? k : k.slice(0, at), slug = at < 0 ? '' : k.slice(at + 1);
  if (!CITIES.some(c => c.id === id)) return null;
  if (!slug) return cityArea(id);
  const H = KZ.c[id];
  if (slug.startsWith('mkr.')) { const p = H && H.places[slugsOf(H.places).indexOf(slug.slice(4))]; return p ? inCity(p) : null; }
  for (const X of [CITY && CITY.id === id ? CITY : null, H]) if (X) { const i = slugsOf(X.ds).indexOf(slug); if (i >= 0) return inCity(X.ds[i]); }
  return null;
}

// ---------------- the city an area is compared with ----------------
// the open city; the catalogue when it is another one or the owner drew zones of their own over it
const homeOf = id => (CITY && CITY.id === id && !CITY.custom ? CITY : KZ.c[id] ? weigh(KZ.c[id]) : null);
// the districts of a city know that they are areas
function markAreas(H) { H.ds.forEach((d, i) => { d.kind = 'dist'; d.city = H.id; d.H = H; d.i = i; }); return H; }
// the index of every area of a catalogue city, by the weights the person has set (the open city keeps its own up to date)
function weigh(H) {
  const w = MK.map(k => S.w[k]).join();
  if (H !== CITY && H.w !== w) { H.w = w; [...H.ds, ...H.places].forEach(d => { d.idx = comfort(d, S.w, H.bounds); }); }
  return H;
}
const inCity = a => (weigh(a.H), a);
// its place among the districts of its city
const placeIn = a => { inCity(a); return 1 + a.H.ds.filter(d => d.idx > a.idx + 1e-9).length; };
// the city as a whole: the satellite's own mean, shares of land weighted by area, stops by the buildings they serve
function cityArea(id) {
  const H = homeOf(id), c = cityById(id);
  if (!H) return null;
  const ds = H.ds, sum = f => ds.reduce((s, d) => s + (f(d) || 0), 0), A = sum(d => d.area) || 1, B = sum(d => d.area * d.dens) || 1, K0 = KZ.c[id] || {};
  const by = k => sum(d => d.area * (d.m[k] || 0)) / A, homes = sum(d => (d.m.nb || 0)) || 1;
  const m = { area: A, parks: by('parks'), water: by('water'), built: sum(d => d.area * d.dens) / A, priv: sum(d => (d.m.nb || 0) * (d.m.priv || 0)) / homes, ind: by('ind'), stops: sum(d => d.m.stops), cover: sum(d => d.area * d.dens * d.transit) / B, nb: sum(d => d.m.nb),
    elev: by('elev'), lst: K0.lst != null ? K0.lst : ds.lstMean, veg: K0.veg != null ? K0.veg : ds.every(d => d.m.veg != null) ? by('veg') : null };
  const a = { kind: 'city', city: id, i: 0, ru: c.n[0], en: c.n[1], kk: c.n[2], label: c.n[0], cen: [0, 0], H, ...figuresOf(m) };
  modelFigures(a, H.base || ds.base);
  a.idx = null;
  return a;
}

// ---------------- names of areas ----------------
// the three cities of republican significance have official districts and no oblast
const OWNOBL = ['71', '75', '79'];
const placeName = p => (S.lang === 'en' ? (p.en && p.en.replace(/\D/g, '') === p.ru.replace(/\D/g, '') ? p.en : translit(p.ru)) : S.lang === 'kk' ? p.kk || p.ru : p.ru);
// full (cards) and short (lists, labels)
const nameOf = a => (a.kind === 'city' ? cn(cityById(a.city)) : a.kind === 'place' ? placeName(a) : cap(dn(a)));
const nickOf = a => (a.kind === 'dist' ? dl(a) : nameOf(a));
const kindOf = a => (a.kind === 'city' ? L('город', 'city', 'қала') : a.kind === 'place' ? L('микрорайон', 'neighbourhood', 'шағын аудан') : L('район', 'district', 'аудан'));
function oblName(id) {
  const c = cityById(id);
  if (OWNOBL.includes(c.ob)) return L('город республиканского значения', 'city of republican significance', 'республикалық маңызы бар қала');
  const o = KZ.map && KZ.map.obl.find(x => x[0] === c.ob);
  return o ? L(o[1], o[2], o[3]) : '';
}
const whereOf = a => (a.kind === 'city' ? oblName(a.city) : a.kind === 'place' && a.H.ds[a.di] ? cn(cityById(a.city)) + ', ' + dn(a.H.ds[a.di]) : cn(cityById(a.city)));

// ---------------- between cities ----------------
// Each city's own index has its own scale, so districts of different cities get a common one: the four measured figures
// (the air of a district is a model tied to the country's mean, it says nothing between cities), from the 5th to the 95th
// percentile of all districts of the country. Without satellite data there is no such index.
const KZW = { green: 0.2, lst: 0.2, transit: 0.15, dens: 0.15 };
const kzVal = (k, a) => (k === 'lst' ? (a.src.lst === 'model' ? null : a.lstAbs) : k === 'green' ? (a.src.green === 'osm' ? null : a.green) : a[k]);
const kzAll = () => CITIES.flatMap(c => { const H = homeOf(c.id); return H ? H.ds : []; });
function kzScale() {
  if (KZ.scale) return KZ.scale;
  const all = CITIES.flatMap(c => (KZ.c[c.id] ? KZ.c[c.id].ds : [])), B = {};
  for (const k of Object.keys(KZW)) { const v = all.map(d => kzVal(k, d)).filter(x => x != null); B[k] = v.length ? [pct(v, 0.05), pct(v, 0.95)] : null; }
  return all.length ? (KZ.scale = B) : B;
}
function kzIdx(a) {
  const B = kzScale();
  let s = 0, t = 0;
  for (const k of Object.keys(KZW)) { const v = kzVal(k, a); if (v == null || !B[k]) return null; s += KZW[k] * norm(k, v, B); t += KZW[k]; }
  return (100 * s) / t;
}
// districts of other cities that are most like this one: greenery, heat against its city, built-up land, private houses, height, stops
const LIKE = [['green', 25], ['lst', 2.5], ['dens', 9], ['priv', 28], ['transit', 30], ['hmean', 4]];
function similarTo(a, n = 4) {
  const v = (d, k) => (k === 'hmean' ? d.m.hmean : k === 'green' || k === 'lst' ? (d.src[k] === 'sat' ? d[k] : null) : d[k]);
  return kzAll().filter(d => d.city !== a.city).map(d => {
    let s = 0, c = 0;
    for (const [k, u] of LIKE) { const x = v(a, k), y = v(d, k); if (x != null && y != null) { s += ((x - y) / u) ** 2; c++; } }
    return { a: d, d: Math.sqrt(s / (c || 1)), c };
  }).filter(x => x.c >= 4).sort((p, q) => p.d - q.d).slice(0, n);
}

// ---------------- files ----------------
function decodeKZ(j) {
  const c = {}, rec = (keys, v) => { const m = {}; keys.forEach((k, i) => { if (v[i] != null) m[k] = v[i]; }); return m; };
  for (const x of j.cities) {
    const raw = x.ds.map(([ru, en, kk, label, cen, v]) => ({ ru, en, kk, label, cen, m: rec(j.keys, v) }));
    const ds = deriveDistricts(raw, null, { meta: { sat: { city: { lst: x.lst } } } });
    c[x.id] = markAreas({ id: x.id, ob: x.ob, at: x.at, lst: x.lst, veg: x.veg, ds, base: ds.base, bounds: boundsOf(ds), places: [], cat: true });
  }
  return { map: j.map, c, scale: null };
}
function decodePlaces(j, cat) {
  for (const id of Object.keys(j.cities)) {
    const H = cat.c[id];
    if (!H) continue;
    H.places = j.cities[id].map(([ru, kk, en, x, z, di, v], i) => {
      const m = {};
      j.keys.forEach((k, n) => { if (v[n] != null) m[k] = v[n]; });
      return modelFigures({ kind: 'place', city: id, i, H, di, ru, en, kk: kk || ru, label: ru, cen: [x, z], ...figuresOf(m) }, H.base);
    });
    H.w = '';
  }
  cat.placed = true;
  return cat;
}
const kzFile = f => fetch('data/' + f, { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
// both may be asked for again after a failure (the phone was offline)
function loadKZ() {
  if (!KZ.p) { KZ.st = 'loading'; KZ.p = kzFile('kz.json').then(j => { Object.assign(KZ, decodeKZ(j)); KZ.st = 'ok'; return KZ; }).catch(e => { KZ.p = null; KZ.st = 'err'; throw e; }); }
  return KZ.p;
}
function loadPlaces() {
  if (!KZ.pp) KZ.pp = Promise.all([loadKZ(), kzFile('places.json')]).then(([, j]) => decodePlaces(j, KZ)).catch(e => { KZ.pp = null; throw e; });
  return KZ.pp;
}
