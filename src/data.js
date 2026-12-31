// ============ data: load and decode a city (map file + satellite and terrain rasters) ============
// Map file = JSON array, one record per line. Coordinates are ints in units of meta.u metres, delta-coded.
let SATMETA = null, DEMMETA = null;

async function fetchProgress(url, onProgress) {
  const res = await fetch(url, { cache: 'force-cache' });
  if (!res.ok) throw new Error('HTTP ' + res.status + ' ' + url);
  const total = +res.headers.get('content-length') || 0;
  if (!res.body || !res.body.getReader) return new Uint8Array(await res.arrayBuffer());
  const rd = res.body.getReader(), parts = [];
  let got = 0;
  for (;;) {
    const { done, value } = await rd.read();
    if (done) break;
    parts.push(value); got += value.length;
    onProgress && onProgress(got, total);
  }
  const all = new Uint8Array(got);
  let o = 0;
  for (const p of parts) { all.set(p, o); o += p.length; }
  return all;
}
// rasters are served as lossless WebP (a quarter smaller); a browser that cannot fetch or decode it gets the PNG
async function loadRaster(base) {
  try { return await loadRaster1(base + '.webp'); } catch (e) { return loadRaster1(base + '.png'); }
}
async function loadRaster1(url) {
  const res = await fetch(url, { cache: 'force-cache' });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const blob = await res.blob();
  let bmp;
  try { bmp = await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); }
  catch (e) { bmp = await createImageBitmap(blob); }
  const cv = document.createElement('canvas');
  cv.width = bmp.width; cv.height = bmp.height;
  const g = cv.getContext('2d', { willReadFrequently: true });
  g.drawImage(bmp, 0, 0);
  const px = g.getImageData(0, 0, bmp.width, bmp.height).data;
  return { w: bmp.width, h: bmp.height, px, bmp };
}
async function fetchCity(id, onProgress) {
  const [metaS, metaD] = await Promise.all([
    SATMETA ? SATMETA : fetch('data/sat.json').then(r => (r.ok ? r.json() : {})).catch(() => ({})),
    DEMMETA ? DEMMETA : fetch('data/dem.json').then(r => (r.ok ? r.json() : {})).catch(() => ({}))
  ]);
  SATMETA = metaS; DEMMETA = metaD;
  const pMap = fetchProgress('data/' + id + '.json', (g, t) => onProgress && onProgress(g, t));
  const pSat = SATMETA[id] ? loadRaster('data/' + id + '_sat').catch(() => null) : Promise.resolve(null);
  const pDem = DEMMETA[id] ? loadRaster('data/' + id + '_dem').catch(() => null) : Promise.resolve(null);
  const [bytes, sat, dem] = await Promise.all([pMap, pSat, pDem]);
  // one step per task so the page keeps painting and answering input while a big city decodes
  await yieldTask();
  const txt = new TextDecoder().decode(bytes);
  await yieldTask();
  const recs = JSON.parse(txt);
  await yieldTask();
  const C = decodeCity(recs);
  C.bytes = bytes.length;
  await yieldTask();
  if (dem) C.dem = makeDEM(dem, DEMMETA[id], C.meta.base || 0);
  await yieldTask();
  if (sat) C.sat = makeSat(sat, SATMETA[id]);
  return C;
}

// street names for search, loaded the first time search opens (cached per city)
const NAMES = new Map();
function fetchNames(id) {
  if (!NAMES.has(id)) NAMES.set(id, fetch('data/' + id + '_names.json', { cache: 'force-cache' }).then(r => (r.ok ? r.json() : { streets: [] })).catch(() => ({ streets: [] })));
  return NAMES.get(id);
}

// terrain: heights relative to the city base level (metres), bilinear from the 60 m grid
function makeDEM(r, m, base) {
  const n = r.w, h = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) h[i] = m.min + (r.px[i * 4] * 256 + r.px[i * 4 + 1]) / 10 - base;
  return { n, cell: m.cell, half: m.half, h, base, max: m.max - base };
}
function demAt(D, x, z) {
  const f = v => (v + D.half) / D.cell - 0.5;
  const fx = clamp(f(x), 0, D.n - 1.001), fz = clamp(f(z), 0, D.n - 1.001);
  const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, n = D.n, h = D.h;
  return (h[j * n + i] * (1 - u) + h[j * n + i + 1] * u) * (1 - v) + (h[(j + 1) * n + i] * (1 - u) + h[(j + 1) * n + i + 1] * u) * v;
}
// satellite: R = summer surface temperature, G = NDVI, B = valid (Landsat 8/9, June–August 2025)
function makeSat(r, m) {
  return { w: r.w, h: r.h, px: r.px, bmp: r.bmp, cell: m.cell, half: m.half, lst: m.lst, dates: m.dates || [], mean: m.mean };
}
function satAt(S2, x, z) {
  const c = Math.floor((x + S2.half) / S2.cell), r = Math.floor((z + S2.half) / S2.cell);
  if (c < 0 || r < 0 || c >= S2.w || r >= S2.h) return null;
  const k = (r * S2.w + c) * 4;
  if (S2.px[k + 2] < 128) return null;
  return { lst: S2.lst[0] + ((S2.px[k] - 1) / 254) * (S2.lst[1] - S2.lst[0]), ndvi: -0.2 + ((S2.px[k + 1] - 1) / 254) * 1.1 };
}

// read one polygon [k, (n, x0, z0, dx, dz, ...)×k] at position i → { rings: [Float32Array(x,z,...)], next }
function readPoly(a, i, u, ox, oz) {
  const k = a[i++], rings = [];
  for (let r = 0; r < k; r++) {
    const n = a[i++], ring = new Float32Array(n * 2);
    let x = a[i++], z = a[i++];
    ring[0] = ox + x * u; ring[1] = oz + z * u;
    for (let v = 1; v < n; v++) { x += a[i++]; z += a[i++]; ring[2 * v] = ox + x * u; ring[2 * v + 1] = oz + z * u; }
    rings.push(ring);
  }
  return { rings, next: i };
}
function readLine(a, i, u) {
  const n = a[i++], pts = new Float32Array(n * 2);
  let x = a[i++], z = a[i++];
  pts[0] = x * u; pts[1] = z * u;
  for (let v = 1; v < n; v++) { x += a[i++]; z += a[i++]; pts[2 * v] = x * u; pts[2 * v + 1] = z * u; }
  return { pts, next: i };
}
function readPoints(a, u) {
  const n = a.length / 2, out = new Float32Array(a.length);
  let x = 0, z = 0;
  for (let k = 0; k < n; k++) { x += a[2 * k]; z += a[2 * k + 1]; out[2 * k] = x * u; out[2 * k + 1] = z * u; }
  return out;
}

function decodeCity(recs) {
  const C = { meta: null, region: [], dists: [], roads: [], rails: [], rivers: [], water: [], green: { park: [], wood: [], grass: [] }, ind: [], stops: new Float32Array(0), trees: new Float32Array(0), marks: [], tiles: [], boxes: [] };
  let u = 0.5;
  for (const r of recs) {
    const t = r[0];
    if (t === 'meta') { C.meta = r[1]; u = C.meta.u; }
    else if (t === 'region') r[1].forEach(p => C.region.push(readPoly(p, 0, u, 0, 0).rings));
    else if (t === 'dist') {
      const polys = r[7].map(p => readPoly(p, 0, u, 0, 0).rings);
      C.dists.push({ id: r[1], ru: r[2], en: r[3], label: r[4], kk: r[8] || '', cen: [r[5][0] * u, r[5][1] * u], m: r[6], polys, rings: polys.flat() });
    } else if (t === 'road') {
      const a = r[2];
      for (let i = 0; i < a.length;) { const L = readLine(a, i, u); C.roads.push({ c: r[1], p: L.pts }); i = L.next; }
    } else if (t === 'rail') {
      const a = r[1];
      for (let i = 0; i < a.length;) { const c = a[i++], L = readLine(a, i, u); C.rails.push({ c, p: L.pts }); i = L.next; }
    } else if (t === 'river') {
      const a = r[1];
      for (let i = 0; i < a.length;) { const w = a[i++], L = readLine(a, i, u); C.rivers.push({ w, p: L.pts }); i = L.next; }
    } else if (t === 'water' || t === 'green' || t === 'ind') {
      const a = t === 'green' ? r[2] : r[1], dst = t === 'water' ? C.water : t === 'ind' ? C.ind : C.green[r[1]] || (C.green[r[1]] = []);
      for (let i = 0; i < a.length;) { const P = readPoly(a, i, u, 0, 0); dst.push(P.rings); i = P.next; }
    } else if (t === 'stops') C.stops = readPoints(r[1], u);
    else if (t === 'trees') C.trees = readPoints(r[1], u);
    else if (t === 'marks') C.marks = r[1].map(m => ({ ru: m[0], en: m[1], x: m[2] * u, z: m[3] * u, k: m[4] }));
    else if (t === 'bld') C.tiles.push({ tx: r[1], tz: r[2], a: r[3] });
    else if (t === 'box') C.boxes.push({ tx: r[1], tz: r[2], a: r[3] });
  }
  C.dists.sort((a, b) => a.id - b.id);
  const bb = C.meta.bbox;
  C.bbox = [bb[0] * u, bb[1] * u, bb[2] * u, bb[3] * u];
  return C;
}

// -------- raster of district ids (scanline fill at cell centres) --------
function makeGrid(bbox, cell, maxN = 3000) {
  const [x0, z0, x1, z1] = bbox;
  const W = Math.max(8, Math.min(maxN, Math.ceil((x1 - x0) / cell))), cs = (x1 - x0) / W;
  const H = Math.max(8, Math.ceil((z1 - z0) / cs));
  return { W, H, x0, z0, cs, g: new Uint8Array(W * H).fill(255) };
}
function fillRings(G, rings, val, arr) {
  const g = arr || G.g, { W, H, x0, z0, cs } = G;
  let zmin = Infinity, zmax = -Infinity;
  for (const r of rings) for (let i = 1; i < r.length; i += 2) { if (r[i] < zmin) zmin = r[i]; if (r[i] > zmax) zmax = r[i]; }
  const r0 = Math.max(0, Math.floor((zmin - z0) / cs - 0.5)), r1 = Math.min(H - 1, Math.ceil((zmax - z0) / cs + 0.5));
  const xs = [];
  for (let row = r0; row <= r1; row++) {
    const z = z0 + (row + 0.5) * cs;
    xs.length = 0;
    for (const r of rings) {
      const n = r.length / 2;
      for (let i = 0, j = n - 1; i < n; j = i++) {
        const zi = r[2 * i + 1], zj = r[2 * j + 1];
        if ((zi > z) !== (zj > z)) { const xi = r[2 * i], xj = r[2 * j]; xs.push(xi + ((z - zi) * (xj - xi)) / (zj - zi)); }
      }
    }
    if (xs.length < 2) continue;
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const c0 = Math.max(0, Math.ceil((xs[k] - x0) / cs - 0.5)), c1 = Math.min(W - 1, Math.floor((xs[k + 1] - x0) / cs - 0.5));
      for (let c = c0; c <= c1; c++) g[row * W + c] = val;
    }
  }
}
function gridAt(G, x, z) {
  const c = Math.floor((x - G.x0) / G.cs), r = Math.floor((z - G.z0) / G.cs);
  if (c < 0 || r < 0 || c >= G.W || r >= G.H) return 255;
  return G.g[r * G.W + c];
}
function pointInRings(x, z, rings) {
  let ins = false;
  for (const r of rings) {
    const n = r.length / 2;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const xi = r[2 * i], zi = r[2 * i + 1], xj = r[2 * j], zj = r[2 * j + 1];
      if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) ins = !ins;
    }
  }
  return ins;
}
function ringsBBox(rings) {
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
  for (const r of rings) for (let i = 0; i < r.length; i += 2) { const x = r[i], z = r[i + 1]; if (x < a) a = x; if (z < b) b = z; if (x > c) c = x; if (z > d) d = z; }
  return [a, b, c, d];
}
function ringArea(r) { let s = 0; const n = r.length / 2; for (let i = 0, j = n - 1; i < n; j = i++) s += r[2 * j] * r[2 * i + 1] - r[2 * i] * r[2 * j + 1]; return s / 2; }

// district raster with an exact test near borders; 250 = inside the city but outside any district
function buildDistGrid(C, zones) {
  const G = makeGrid(C.bbox, 14);
  C.region.forEach(p => fillRings(G, p, 250));
  zones.forEach((d, i) => fillRings(G, d.rings, i));
  G.zones = zones;
  G.at = (x, z) => {
    const v = gridAt(G, x, z);
    const c = Math.floor((x - G.x0) / G.cs), r = Math.floor((z - G.z0) / G.cs);
    if (c > 0 && r > 0 && c < G.W - 1 && r < G.H - 1) {
      const g = G.g, W = G.W, k = r * W + c;
      if (g[k - 1] === v && g[k + 1] === v && g[k - W] === v && g[k + W] === v) return v;
    }
    for (let i = 0; i < zones.length; i++) if (pointInRings(x, z, zones[i].rings)) return i;
    return v === 250 ? 250 : 255;
  };
  return G;
}

// -------- per-building summary (centroid, footprint, height) for metrics of uploaded zones --------
function buildingSummary(C) {
  let n = 0;
  for (const t of C.tiles) { const a = t.a; for (let i = 0; i < a.length;) { i += 2; const k = a[i++]; for (let r = 0; r < k; r++) { const m = a[i++]; i += 2 * m; } n++; } }
  for (const b of C.boxes) n += b.a.length / 6;
  const cx = new Float32Array(n), cz = new Float32Array(n), ar = new Float32Array(n), hh = new Float32Array(n);
  const u = C.meta.u, T = C.meta.tile;
  let b = 0;
  for (const t of C.tiles) {
    const a = t.a, ox = t.tx * T, oz = t.tz * T;
    for (let i = 0; i < a.length;) {
      const h = a[i++] / 10; i++;
      const k = a[i++];
      let area = 0, sx = 0, sz = 0, cnt = 0;
      for (let r = 0; r < k; r++) {
        const m = a[i++];
        let x = a[i++], z = a[i++], px = x, pz = z;
        const x0 = x, z0 = z;
        let s = 0;
        for (let v = 1; v < m; v++) { x += a[i++]; z += a[i++]; s += px * z - x * pz; if (r === 0) { sx += x; sz += z; cnt++; } px = x; pz = z; }
        s += px * z0 - x0 * pz;
        if (r === 0) { sx += x0; sz += z0; cnt++; }
        area += (r === 0 ? 1 : -1) * Math.abs(s / 2);
      }
      cx[b] = ox + (sx / cnt) * u; cz[b] = oz + (sz / cnt) * u; ar[b] = Math.max(0, area) * u * u; hh[b] = h; b++;
    }
  }
  for (const t of C.boxes) {
    const a = t.a, ox = t.tx * T, oz = t.tz * T;
    for (let i = 0; i < a.length; i += 6) { cx[b] = ox + a[i] * u; cz[b] = oz + a[i + 1] * u; ar[b] = a[i + 2] * a[i + 3] * u * u; hh[b] = a[i + 5] / 10; b++; }
  }
  return { n, cx, cz, ar, hh };
}

// metrics for arbitrary zones (uploaded GeoJSON), from the same map and satellite layers
function zoneMetrics(C, zones) {
  const G = buildDistGrid(C, zones), cells = new Float64Array(zones.length);
  for (let k = 0; k < G.g.length; k++) if (G.g[k] < 250) cells[G.g[k]]++;
  const cover = layers => {
    const R = new Uint8Array(G.W * G.H);
    layers.forEach(rings => fillRings(G, rings, 1, R));
    const s = new Float64Array(zones.length);
    for (let k = 0; k < R.length; k++) if (R[k] && G.g[k] < 250) s[G.g[k]]++;
    return s;
  };
  const parksC = cover([...C.green.park, ...C.green.wood, ...C.green.grass]), waterC = cover(C.water), indC = cover(C.ind);
  const lstS = new Float64Array(zones.length), lstN = new Float64Array(zones.length), vegN = new Float64Array(zones.length);
  if (C.sat) {
    for (let r = 0; r < G.H; r += 2) for (let c = 0; c < G.W; c += 2) {
      const z = G.g[r * G.W + c];
      if (z >= 250) continue;
      const s = satAt(C.sat, G.x0 + (c + 0.5) * G.cs, G.z0 + (r + 0.5) * G.cs);
      if (!s) continue;
      lstS[z] += s.lst; lstN[z]++; if (s.ndvi > 0.4) vegN[z]++;
    }
  }
  const B = C.bsum || (C.bsum = buildingSummary(C));
  const st = C.stops, cs = 400, hash = new Map();
  for (let i = 0; i < st.length; i += 2) { const key = Math.floor(st[i] / cs) + ',' + Math.floor(st[i + 1] / cs); (hash.get(key) || hash.set(key, []).get(key)).push(st[i], st[i + 1]); }
  const near = (x, z) => { const gx = Math.floor(x / cs), gz = Math.floor(z / cs); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const l = hash.get(gx + a + ',' + (gz + b)); if (l) for (let i = 0; i < l.length; i += 2) { const dx = l[i] - x, dz = l[i + 1] - z; if (dx * dx + dz * dz < 160000) return true; } } return false; };
  const acc = zones.map(() => ({ fa: 0, floor: 0, res: 0, house: 0, cov: 0, all: 0, nb: 0, hs: 0, stops: 0 }));
  for (let i = 0; i < st.length; i += 2) { const z = G.at(st[i], st[i + 1]); if (z < 250) acc[z].stops++; }
  for (let b = 0; b < B.n; b++) {
    const z = G.at(B.cx[b], B.cz[b]);
    if (z >= 250) continue;
    const a = acc[z], A = B.ar[b], h = B.hh[b];
    a.fa += A; a.floor += A * Math.max(1, Math.round(h / 3.1)); a.nb++; a.hs += h;
    if (A >= 40) { a.res += A; if (h <= 7.5 && A <= 320) a.house += A; }
    if (A >= 25) { a.all += A; if (near(B.cx[b], B.cz[b])) a.cov += A; }
  }
  return zones.map((zn, i) => {
    const area = cells[i] * G.cs * G.cs || 1, a = acc[i], n = cells[i] || 1;
    return { area: Math.round(area / 1e4) / 100, parks: 100 * parksC[i] / n, water: 100 * waterC[i] / n, built: 100 * a.fa / area, far: a.floor / area,
      priv: a.res ? 100 * a.house / a.res : 0, ind: 100 * indC[i] / n, stops: a.stops, cover: a.all ? 100 * a.cov / a.all : 0, nb: a.nb, hmean: a.nb ? a.hs / a.nb : 0, tall: 0,
      lst: lstN[i] ? lstS[i] / lstN[i] : null, veg: lstN[i] ? 100 * vegN[i] / lstN[i] : null };
  });
}
