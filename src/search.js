// ============ search: districts and streets of the current city ============
// street words and punctuation do not take part in matching; Latin input is matched against transliteration
const STREET_WORDS = new Set(['улица', 'ул', 'проспект', 'пр', 'пр-т', 'переулок', 'пер', 'бульвар', 'б-р', 'шоссе', 'микрорайон', 'мкр', 'площадь', 'пл', 'тупик', 'проезд',
  'көшесі', 'көш', 'даңғылы', 'даңғ', 'шағын', 'ауданы', 'тұйығы', 'алаңы', 'street', 'avenue', 'ave', 'st', 'lane', 'microdistrict', 'district', 'район']);
function searchNorm(s) {
  return String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/[«»"'“”„.,;:()!?/\\-]+/g, ' ').split(/\s+/).filter(w => w && !STREET_WORDS.has(w)).join(' ');
}
const latin = s => translit(s).toLowerCase();
const hasLatin = s => /[a-z]/i.test(s);

// districts (t 'd', index i) and streets (t 's', box bb, line parts) with their search keys
function buildIndex(ds, names) {
  const out = [];
  ds.forEach((d, n) => {
    const k1 = [searchNorm(d.ru), searchNorm(d.label), searchNorm(d.kk || kkName(d))].filter(Boolean).join(' | ');
    out.push({ t: 'd', i: d.i != null ? d.i : n, name: d.label || d.ru, k1, k2: [latin(k1), searchNorm(d.en)].filter(Boolean).join(' | ') });
  });
  for (const s of (names && names.streets) || []) {
    const [ru, en, kk, bb, line] = s, k1 = [searchNorm(ru), searchNorm(kk)].filter(Boolean).join(' | ');
    out.push({ t: 's', name: ru, en, kk, bb, line, len: Math.hypot(bb[2] - bb[0], bb[3] - bb[1]), k1, k2: [latin(k1), searchNorm(en)].filter(Boolean).join(' | ') });
  }
  return out;
}
// districts first; within each, names with a word starting with the query, then names containing it; longer streets first
function query(idx, q, n = 8) {
  const qn = searchNorm(q);
  if (!qn) return [];
  const key = hasLatin(qn) ? 'k2' : 'k1', esc2 = qn.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), word = new RegExp('(^|[\\s|])' + esc2);
  const hits = [];
  for (const e of idx) {
    const k = e[key];
    if (!k || k.indexOf(qn) < 0) continue;
    hits.push({ e, s: (e.t === 'd' ? 0 : 2) + (word.test(k) ? 0 : 1) });
  }
  hits.sort((a, b) => a.s - b.s || (b.e.len || 0) - (a.e.len || 0) || a.e.name.localeCompare(b.e.name, 'ru'));
  return hits.slice(0, n).map(h => h.e);
}

// ---------------- UI ----------------
const SR = { idx: null, cobj: null, loading: false, res: [], act: 0, enter: false, last: null };
function searchIndex() {
  if (SR.idx && SR.cobj === CITY) return SR.idx;
  const cobj = CITY, id = S.city;
  SR.cobj = cobj;
  SR.idx = buildIndex(cobj ? cobj.ds : [], null);
  SR.loading = true;
  fetchNames(id).then(names => {
    if (SR.cobj !== cobj) return;
    SR.idx = buildIndex(cobj ? cobj.ds : [], names);
    SR.loading = false;
    searchInput();
    if (SR.enter) { SR.enter = false; if (SR.res.length) pickResult(SR.res[SR.act] || SR.res[0]); }
  });
  return SR.idx;
}
// the other cities are found too: from any city, a name typed here opens that city
function cityHits(q) {
  const n = searchNorm(q);
  if (n.length < 2) return [];
  return CITIES.filter(c => c.id !== S.city && c.n.some(x => { const k = searchNorm(x); return k.startsWith(n) || latin(k).startsWith(n); })).map(c => ({ t: 'c', id: c.id, name: cn(c) }));
}
function openSearch() {
  const el = $('#search');
  el.innerHTML = `<div class="sbox"><button type="button" class="ib" data-act="searchclose" aria-label="${L('Закрыть поиск', 'Close search', 'Іздеуді жабу')}"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button>
    <input id="sq" type="search" autocomplete="off" enterkeyhint="search" placeholder="${L('Район, улица или город', 'District, street or city', 'Аудан, көше немесе қала')}" aria-label="${L('Район, улица или город', 'District, street or city', 'Аудан, көше немесе қала')}" aria-controls="sres"></div>
    <div id="sres" role="listbox"></div>`;
  el.hidden = false;
  document.body.classList.add('search-on');
  $('#bSearch').setAttribute('aria-expanded', 'true');
  SR.res = []; SR.act = 0; SR.enter = false;
  searchIndex();
  const inp = $('#sq');
  inp.addEventListener('input', searchInput);
  inp.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (SR.res.length) { SR.act = (SR.act + (e.key === 'ArrowDown' ? 1 : SR.res.length - 1)) % SR.res.length; renderResults(); } }
    else if (e.key === 'Enter') { e.preventDefault(); if (SR.res.length) pickResult(SR.res[SR.act]); else if (SR.loading) SR.enter = true; }
    else if (e.key === 'Escape') { e.preventDefault(); closeSearch(); }
  });
  inp.focus();
  renderResults();
}
function closeSearch() {
  $('#search').hidden = true;
  document.body.classList.remove('search-on');
  $('#bSearch').setAttribute('aria-expanded', 'false');
}
function searchInput() {
  const inp = $('#sq');
  if (!inp) return;
  const hits = query(SR.idx || [], inp.value, 8), ds = hits.filter(e => e.t === 'd');
  SR.res = [...ds, ...cityHits(inp.value), ...hits.filter(e => e.t !== 'd')].slice(0, 9);
  SR.act = 0;
  renderResults();
}
function streetPlace(e) {
  if (!E.grid || !CITY) return '';
  const i = E.grid.at((e.bb[0] + e.bb[2]) / 2, (e.bb[1] + e.bb[3]) / 2);
  return i < 250 && CITY.ds[i] ? dl(CITY.ds[i]) : '';
}
function renderResults() {
  const box = $('#sres');
  if (!box) return;
  const q = ($('#sq') || {}).value || '';
  // nothing typed yet: the districts of this city, ready to pick
  if (!q.trim()) {
    box.innerHTML = (CITY ? `<p class="sgrp">${CITY.zones ? L('Зоны', 'Zones', 'Аймақтар') : L('Районы', 'Districts', 'Аудандар')}</p><div class="sall">${CITY.ds.slice().sort((a, b) => b.idx - a.idx).map(d => `<button type="button" class="chip" data-act="spickd:${d.i}">${esc(dl(d))}</button>`).join('')}</div>` : '')
      + (SR.loading ? `<p class="smsg">${L('Загружаю улицы…', 'Loading streets…', 'Көшелер жүктелуде…')}</p>` : '');
    return;
  }
  if (!SR.res.length) { box.innerHTML = `<p class="smsg">${SR.loading ? L('Загружаю улицы…', 'Loading streets…', 'Көшелер жүктелуде…') : L('Ничего не нашлось. Проверьте название или введите часть слова.', 'Nothing found. Check the name or type part of a word.', 'Ештеңе табылмады. Атауын тексеріңіз немесе сөздің бір бөлігін енгізіңіз.')}</p>`; return; }
  let html = '', last = '';
  SR.res.forEach((e, n) => {
    if (e.t === 'd' && !(CITY && CITY.ds[e.i])) return;
    if (e.t !== last) { last = e.t; html += `<p class="sgrp">${e.t === 'd' ? (CITY && CITY.zones ? L('Зоны', 'Zones', 'Аймақтар') : L('Районы', 'Districts', 'Аудандар')) : e.t === 'c' ? L('Города', 'Cities', 'Қалалар') : L('Улицы', 'Streets', 'Көшелер')}</p>`; }
    const lv = e.t === 'c' ? liveOf(e.id) : null;
    const nm = e.t === 'd' ? dl(CITY.ds[e.i]) : e.t === 'c' ? e.name : S.lang === 'en' && e.en ? e.en : S.lang === 'kk' && e.kk ? e.kk : e.name;
    const sub = e.t === 'd' ? lensFmt(S.lens, lensVal(S.lens, CITY.ds[e.i])) : e.t === 'c' ? (lv && lv.t != null ? nf(lv.t, 0) + '°' : '') : streetPlace(e);
    html += `<button type="button" role="option" class="sopt" aria-selected="${n === SR.act}" data-act="spick:${n}"><span>${esc(nm)}</span><small>${esc(sub)}</small></button>`;
  });
  box.innerHTML = html;
}
function pickResult(e) {
  if (!e) return;
  SR.last = e;
  closeSearch();
  if (e.t === 'd') { selectD(e.i); return; }
  if (e.t === 'c') { switchCity(e.id); return; }
  if (!E.ok) return;
  const [x0, z0, x1, z1] = e.bb, s = camState(), p = 0.9, d = clamp(fitDist(x1 - x0, z1 - z0, p), 400, 30000), sh = viewShift(d, p, s.a);
  flyTo({ x: (x0 + x1) / 2 + sh.x, z: (z0 + z1) / 2 + sh.z, d, p, a: s.a }, 1200);
  highlightStreet(e.line);
}
// the street as a bright ribbon over the flat layers, gone after `ms`
function highlightStreet(parts, ms = 6000) {
  if (E.hl) { E.hl.geometry.dispose(); E.hl.material.dispose(); if (E.city) E.city.remove(E.hl); E.hl = null; }
  if (E.hlAnim) { E.anims = E.anims.filter(a => a !== E.hlAnim); E.hlAnim = null; }
  if (!E.city || !parts || !parts.length) return;
  const lines = parts.map(a => { const n = a.length / 2, p = new Float32Array(n * 2); let x = 0, z = 0; for (let k = 0; k < n; k++) { x += a[2 * k]; z += a[2 * k + 1]; p[2 * k] = x; p[2 * k + 1] = z; } return { p, c: 0 }; });
  const m = addMesh(ribbonGeo(lines, 60, 1.6), ribbonMat([9], [3], [COL.sel], 19), 14, false);
  E.hl = m;
  E.hlAnim = anim(ms, () => {}, () => { E.hlAnim = null; if (E.hl === m) { m.geometry.dispose(); m.material.dispose(); if (E.city) E.city.remove(m); E.hl = null; requestRender(); } });
}
