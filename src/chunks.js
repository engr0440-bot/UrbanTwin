// ============ chunk geometry: buildings and flat layers, built per 1.5 km chunk ============
const earcut = THREE.earcut;
// triangulate polygons, split large triangles and lift them onto the terrain
function drapeTris(polys, maxEdge = 70) {
  const P = [], I = [];
  const mids = new Map();
  const add = (x, z) => { P.push(x, z); return P.length / 2 - 1; };
  const mid = (a, b) => { const k = a < b ? a * 4194304 + b : b * 4194304 + a; let m = mids.get(k); if (m == null) { m = add((P[2 * a] + P[2 * b]) / 2, (P[2 * a + 1] + P[2 * b + 1]) / 2); mids.set(k, m); } return m; };
  const L2 = maxEdge * maxEdge;
  const d2 = (a, b) => { const dx = P[2 * a] - P[2 * b], dz = P[2 * a + 1] - P[2 * b + 1]; return dx * dx + dz * dz; };
  const split = (a, b, c, depth) => {
    const ab = d2(a, b), bc = d2(b, c), ca = d2(c, a), mx = Math.max(ab, bc, ca);
    if (mx <= L2 || depth > 12) { I.push(a, b, c); return; }
    if (mx === ab) { const m = mid(a, b); split(a, m, c, depth + 1); split(m, b, c, depth + 1); }
    else if (mx === bc) { const m = mid(b, c); split(a, b, m, depth + 1); split(a, m, c, depth + 1); }
    else { const m = mid(c, a); split(a, b, m, depth + 1); split(m, b, c, depth + 1); }
  };
  for (const p of polys) {
    const flat = [], holes = [], v0 = P.length / 2;
    p.forEach((r, k) => { if (k) holes.push(flat.length / 2); for (let i = 0; i < r.length; i += 2) { flat.push(r[i], r[i + 1]); add(r[i], r[i + 1]); } });
    const tri = earcut(flat, holes.length ? holes : null, 2);
    mids.clear();
    for (let i = 0; i < tri.length; i += 3) split(v0 + tri[i], v0 + tri[i + 1], v0 + tri[i + 2], 0);
  }
  return { P, I };
}
function drapeGeo(polys, maxEdge = 70, lift = 0.4) {
  const { P, I } = drapeTris(polys, maxEdge);
  const n = P.length / 2, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const x = P[2 * i], z = P[2 * i + 1]; pos[3 * i] = x; pos[3 * i + 1] = hT(x, z) + lift; pos[3 * i + 2] = z; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(new THREE.BufferAttribute(n > 65535 ? new Uint32Array(I) : new Uint16Array(I), 1));
  g.computeBoundingSphere();
  return g;
}
function ribbonGeo(lines, maxSeg = 60, lift = 0.6) {
  // lines: [{ p: Float32Array(x,z,...), c: class 0..7, closed }] — long segments are split so ribbons follow the terrain
  let ns = 0;
  for (const l of lines) {
    const p = l.p, n = p.length / 2, m = n - 1 + (l.closed ? 1 : 0);
    for (let i = 0; i < m; i++) { const j = (i + 1) % n, Ln = Math.hypot(p[2 * j] - p[2 * i], p[2 * j + 1] - p[2 * i + 1]); ns += Math.max(1, Math.ceil(Ln / maxSeg)); }
  }
  const pos = new Float32Array(ns * 12), ex = new Int8Array(ns * 16), big = ns * 4 > 65535;
  const idx = big ? new Uint32Array(ns * 6) : new Uint16Array(ns * 6);
  let s = 0;
  for (const l of lines) {
    const p = l.p, n = p.length / 2, m = n - 1 + (l.closed ? 1 : 0);
    for (let i = 0; i < m; i++) {
      const j = (i + 1) % n, ax0 = p[2 * i], az0 = p[2 * i + 1], bx0 = p[2 * j], bz0 = p[2 * j + 1];
      let dx = bx0 - ax0, dz = bz0 - az0;
      const len = Math.hypot(dx, dz) || 1, k = Math.max(1, Math.ceil(len / maxSeg));
      dx /= len; dz /= len;
      const nx = -dz, nz = dx;
      for (let q = 0; q < k; q++) {
        const t0 = q / k, t1 = (q + 1) / k, ax = ax0 + (bx0 - ax0) * t0, az = az0 + (bz0 - az0) * t0, bx = ax0 + (bx0 - ax0) * t1, bz = az0 + (bz0 - az0) * t1;
        const ha = hT(ax, az) + lift, hb = hT(bx, bz) + lift, v = s * 4, o = v * 3;
        pos[o] = ax; pos[o + 1] = ha; pos[o + 2] = az; pos[o + 3] = ax; pos[o + 4] = ha; pos[o + 5] = az;
        pos[o + 6] = bx; pos[o + 7] = hb; pos[o + 8] = bz; pos[o + 9] = bx; pos[o + 10] = hb; pos[o + 11] = bz;
        const capA = q === 0 ? 1 : 0, capB = q === k - 1 ? 1 : 0;
        const off = [-dx * capA + nx, -dz * capA + nz, -dx * capA - nx, -dz * capA - nz, dx * capB + nx, dz * capB + nz, dx * capB - nx, dz * capB - nz];
        for (let e = 0; e < 4; e++) { const w = (v + e) * 4; ex[w] = Math.round(off[2 * e] * 64); ex[w + 1] = Math.round(off[2 * e + 1] * 64); ex[w + 2] = l.c; ex[w + 3] = 0; }
        const qq = s * 6;
        idx[qq] = v; idx[qq + 1] = v + 2; idx[qq + 2] = v + 1; idx[qq + 3] = v + 1; idx[qq + 4] = v + 2; idx[qq + 5] = v + 3;
        s++;
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('ex', new THREE.BufferAttribute(ex, 4));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
  return g;
}
// buildings of a group of tiles → Int16 positions (units of u from the group origin; decimetres up incl. terrain)
function tileGeo(list, gx, gz, C, G) {
  const u = C.meta.u, T = C.meta.tile, OX = gx * T, OZ = gz * T;
  let nv = 0, ni = 0;
  for (const t of list) {
    const a = t.a;
    for (let i = 0; i < a.length;) {
      i += 2;
      const k = a[i++];
      let V = 0;
      for (let r = 0; r < k; r++) { const m = a[i++]; V += m; i += 2 * m; }
      nv += V * 2; ni += V * 6 + Math.max(0, V + 2 * (k - 1) - 2) * 3;
    }
  }
  const pos = new Int16Array(nv * 3), did = new Uint8Array(nv), by = new Int16Array(nv), idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  let v = 0, ii = 0;
  const flat = [], holes = [];
  for (const t of list) {
  const a = t.a, ox = t.tx * T, oz = t.tz * T, sx = Math.round((ox - OX) / u), sz = Math.round((oz - OZ) / u);
  for (let i = 0; i < a.length;) {
    const h = a[i++], mh = a[i++], k = a[i++], v0 = v;
    flat.length = 0; holes.length = 0;
    let cx = 0, cz = 0, cn = 0, base = Infinity;
    { let j = i; const m = a[j++]; let x = a[j++], z = a[j++]; for (let q = 0; q < m; q++) { if (q) { x += a[j++]; z += a[j++]; } const g = hT(ox + x * u, oz + z * u); if (g < base) base = g; } }
    const bdm = Math.round(base * 10), bot = bdm + mh - 3, top = bdm + h;
    for (let r = 0; r < k; r++) {
      const m = a[i++], rs = v, f0 = flat.length;
      if (r) holes.push(f0 / 2);
      let x = a[i++], z = a[i++];
      for (let q = 0; q < m; q++) {
        if (q) { x += a[i++]; z += a[i++]; }
        const o = v * 3;
        pos[o] = x + sx; pos[o + 1] = bot; pos[o + 2] = z + sz;
        pos[o + 3] = x + sx; pos[o + 4] = top; pos[o + 5] = z + sz;
        v += 2;
        flat.push(x, z);
        if (!r) { cx += x; cz += z; cn++; }
      }
      let s2 = 0;
      for (let q = 0, w = m - 1; q < m; w = q++) s2 += flat[f0 + 2 * w] * flat[f0 + 2 * q + 1] - flat[f0 + 2 * q] * flat[f0 + 2 * w + 1];
      const out = r === 0 ? s2 > 0 : s2 < 0;
      for (let q = 0; q < m; q++) {
        const A = rs + 2 * q, B = rs + 2 * ((q + 1) % m);
        if (out) { idx[ii++] = A; idx[ii++] = B + 1; idx[ii++] = B; idx[ii++] = A; idx[ii++] = A + 1; idx[ii++] = B + 1; }
        else { idx[ii++] = A; idx[ii++] = B; idx[ii++] = B + 1; idx[ii++] = A; idx[ii++] = B + 1; idx[ii++] = A + 1; }
      }
    }
    const tri = earcut(flat, holes.length ? holes : null, 2);
    for (let q = 0; q + 2 < tri.length && ii + 3 <= idx.length; q += 3) {
      const a0 = tri[q], a1 = tri[q + 1], a2 = tri[q + 2];
      const cr = (flat[2 * a1] - flat[2 * a0]) * (flat[2 * a2 + 1] - flat[2 * a0 + 1]) - (flat[2 * a1 + 1] - flat[2 * a0 + 1]) * (flat[2 * a2] - flat[2 * a0]);
      idx[ii++] = v0 + 2 * a0 + 1;
      if (cr < 0) { idx[ii++] = v0 + 2 * a1 + 1; idx[ii++] = v0 + 2 * a2 + 1; } else { idx[ii++] = v0 + 2 * a2 + 1; idx[ii++] = v0 + 2 * a1 + 1; }
    }
    const d = G ? G.at(ox + (cx / cn) * u, oz + (cz / cn) * u) : 255;
    did.fill(d >= 250 ? PAL_N - 1 : d, v0, v);
    by.fill(bdm, v0, v);
  }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('did', new THREE.BufferAttribute(did, 1));
  g.setAttribute('by', new THREE.BufferAttribute(by, 1));
  g.setIndex(new THREE.BufferAttribute(ii < idx.length ? idx.subarray(0, ii) : idx, 1));
  g.computeBoundingSphere();
  return g;
}
// rectangular buildings of one tile → instanced unit boxes
let BOXBASE = null;
const boxBase = () => ({ p: new Float32Array([-0.5, 0, -0.5, 0.5, 0, -0.5, 0.5, 0, 0.5, -0.5, 0, 0.5, -0.5, 1, -0.5, 0.5, 1, -0.5, 0.5, 1, 0.5, -0.5, 1, 0.5]),
  i: new Uint16Array([4, 7, 6, 4, 6, 5, 0, 4, 5, 0, 5, 1, 3, 2, 6, 3, 6, 7, 1, 5, 6, 1, 6, 2, 0, 3, 7, 0, 7, 4]) });
function boxGeo(list, C, G, minA) {
  const u = C.meta.u, T = C.meta.tile;
  let n0 = 0;
  for (const t of list) n0 += t.a.length / 6;
  if (!BOXBASE) {
    BOXBASE = { p: new Float32Array([-0.5, 0, -0.5, 0.5, 0, -0.5, 0.5, 0, 0.5, -0.5, 0, 0.5, -0.5, 1, -0.5, 0.5, 1, -0.5, 0.5, 1, 0.5, -0.5, 1, 0.5]),
      i: new Uint16Array([4, 7, 6, 4, 6, 5, 0, 4, 5, 0, 5, 1, 3, 2, 6, 3, 6, 7, 1, 5, 6, 1, 6, 2, 0, 3, 7, 0, 7, 4]) };
  }
  const iP = new Float32Array(n0 * 4), iS = new Float32Array(n0 * 3), iD = new Uint8Array(n0);
  let n = 0, x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity, hm = -Infinity, hl = Infinity;
  for (const t of list) {
  const a = t.a, ox = t.tx * T, oz = t.tz * T;
  for (let i = 0; i < a.length; i += 6) {
    const A = a[i + 2] * a[i + 3] * u * u;
    if (A < minA) continue;
    const x = ox + a[i] * u, z = oz + a[i + 1] * u, la = a[i + 2] * u, lb = a[i + 3] * u, ang = (a[i + 4] / 1000) * Math.PI, h = a[i + 5] / 10;
    const ca = Math.cos(ang) * 0.5, sa = Math.sin(ang) * 0.5;
    let base = Infinity;
    for (let c = 0; c < 4; c++) {
      const sx = c & 1 ? 1 : -1, sz = c & 2 ? 1 : -1, px = sx * la * ca - sz * lb * sa, pz = sx * la * sa + sz * lb * ca, g = hT(x + px, z + pz);
      if (g < base) base = g;
    }
    iP[n * 4] = x; iP[n * 4 + 1] = z; iP[n * 4 + 2] = base; iP[n * 4 + 3] = h;
    iS[n * 3] = la; iS[n * 3 + 1] = lb; iS[n * 3 + 2] = ang;
    const d = G ? G.at(x, z) : 255;
    iD[n] = d >= 250 ? PAL_N - 1 : d;
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; if (base + h > hm) hm = base + h; if (base < hl) hl = base;
    n++;
  }
  }
  if (!n) return null;
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(BOXBASE.p, 3));
  g.setIndex(new THREE.BufferAttribute(BOXBASE.i, 1));
  g.setAttribute('iP', new THREE.InstancedBufferAttribute(n < n0 ? iP.slice(0, n * 4) : iP, 4));
  g.setAttribute('iS', new THREE.InstancedBufferAttribute(n < n0 ? iS.slice(0, n * 3) : iS, 3));
  g.setAttribute('iD', new THREE.InstancedBufferAttribute(n < n0 ? iD.slice(0, n) : iD, 1));
  g.instanceCount = n;
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3((x0 + x1) / 2, (hm + hl) / 2, (z0 + z1) / 2), Math.hypot(x1 - x0, z1 - z0, hm - hl) / 2 + 60);
  return g;
}

// ---------------- buildings by chunk, largest first ----------------
// Records point into the encoded tile arrays: per building [h dm, min h dm, rings, (points, x0, z0, dx, dz…)…] in units of u.
function bldRecords(list, C, thr = 0) {
  const u = C.meta.u, recs = [];
  list.forEach((t, ti) => {
    const a = t.a;
    for (let i = 0; i < a.length;) {
      const i0 = i, h = a[i++];
      i++;
      const k = a[i++];
      let V = 0, area = 0;
      for (let r = 0; r < k; r++) {
        const m = a[i++];
        if (r === 0) {
          let x = a[i], z = a[i + 1], j = i + 2, s2 = 0;
          const x0 = x, z0 = z;
          for (let q = 1; q < m; q++) { const nx = x + a[j++], nz = z + a[j++]; s2 += x * nz - nx * z; x = nx; z = nz; }
          s2 += x * z0 - x0 * z;
          area = (Math.abs(s2) / 2) * u * u;
        }
        V += m; i += 2 * m;
      }
      const s = bldSize(area, h / 10);
      if (s >= thr) recs.push({ t: ti, i: i0, s, nv: V * 2, ni: V * 6 + Math.max(0, V + 2 * (k - 1) - 2) * 3 });
    }
  });
  return recs;
}
// one building into the output arrays: walls and a flat roof; (wx, wz) = world origin of the record's coordinates,
// (sx, sz) = offset of that origin from the mesh origin in units of u; bb grows to the building's world box
function emitPoly(a, i, sx, sz, wx, wz, u, G, o, bb) {
  const h = a[i++], mh = a[i++], k = a[i++], v0 = o.v, flat = [], holes = [];
  let cx = 0, cz = 0, cn = 0, base = Infinity;
  { let j = i; const m = a[j++]; let x = a[j++], z = a[j++]; for (let q = 0; q < m; q++) { if (q) { x += a[j++]; z += a[j++]; } const g = hT(wx + x * u, wz + z * u); if (g < base) base = g; } }
  const bdm = Math.round(base * 10), bot = bdm + mh - 3, top = bdm + h;
  for (let r = 0; r < k; r++) {
    const m = a[i++], rs = o.v, f0 = flat.length;
    if (r) holes.push(f0 / 2);
    let x = a[i++], z = a[i++];
    for (let q = 0; q < m; q++) {
      if (q) { x += a[i++]; z += a[i++]; }
      const p = o.v * 3;
      o.pos[p] = x + sx; o.pos[p + 1] = bot; o.pos[p + 2] = z + sz;
      o.pos[p + 3] = x + sx; o.pos[p + 4] = top; o.pos[p + 5] = z + sz;
      o.v += 2;
      flat.push(x, z);
      if (!r) {
        cx += x; cz += z; cn++;
        const X = wx + x * u, Z = wz + z * u;
        if (X < bb[0]) bb[0] = X; if (X > bb[3]) bb[3] = X; if (Z < bb[2]) bb[2] = Z; if (Z > bb[5]) bb[5] = Z;
      }
    }
    let s2 = 0;
    for (let q = 0, w = m - 1; q < m; w = q++) s2 += flat[f0 + 2 * w] * flat[f0 + 2 * q + 1] - flat[f0 + 2 * q] * flat[f0 + 2 * w + 1];
    const out = r === 0 ? s2 > 0 : s2 < 0, idx = o.idx;
    for (let q = 0; q < m; q++) {
      const A = rs + 2 * q, B = rs + 2 * ((q + 1) % m);
      if (out) { idx[o.ii++] = A; idx[o.ii++] = B + 1; idx[o.ii++] = B; idx[o.ii++] = A; idx[o.ii++] = A + 1; idx[o.ii++] = B + 1; }
      else { idx[o.ii++] = A; idx[o.ii++] = B; idx[o.ii++] = B + 1; idx[o.ii++] = A; idx[o.ii++] = B + 1; idx[o.ii++] = A + 1; }
    }
  }
  const tri = earcut(flat, holes.length ? holes : null, 2);
  for (let q = 0; q + 2 < tri.length && o.ii + 3 <= o.idx.length; q += 3) {
    const a0 = tri[q], a1 = tri[q + 1], a2 = tri[q + 2];
    const cr = (flat[2 * a1] - flat[2 * a0]) * (flat[2 * a2 + 1] - flat[2 * a0 + 1]) - (flat[2 * a1 + 1] - flat[2 * a0 + 1]) * (flat[2 * a2] - flat[2 * a0]);
    o.idx[o.ii++] = v0 + 2 * a0 + 1;
    if (cr < 0) { o.idx[o.ii++] = v0 + 2 * a1 + 1; o.idx[o.ii++] = v0 + 2 * a2 + 1; } else { o.idx[o.ii++] = v0 + 2 * a2 + 1; o.idx[o.ii++] = v0 + 2 * a1 + 1; }
  }
  const d = G ? G.at(wx + (cx / cn) * u, wz + (cz / cn) * u) : 255;
  o.did.fill(d >= 250 ? PAL_N - 1 : d, v0, o.v);
  o.by.fill(bdm, v0, o.v);
  if (base < bb[1]) bb[1] = base;
  if (base + h / 10 > bb[4]) bb[4] = base + h / 10;
}
// recs: [{ a, i, sx, sz, wx, wz, s, nv, ni }] already sorted by size → geometry with cumulative index counts
function polyGeo(recs, u, G) {
  let nv = 0, ni = 0;
  for (const r of recs) { nv += r.nv; ni += r.ni; }
  const o = { v: 0, ii: 0, pos: new Int16Array(nv * 3), did: new Uint8Array(nv), by: new Int16Array(nv), idx: nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni) };
  const sz = new Float32Array(recs.length), cum = new Uint32Array(recs.length + 1), bb = new Float32Array([Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]);
  recs.forEach((r, n) => { emitPoly(r.a, r.i, r.sx, r.sz, r.wx, r.wz, u, G, o, bb); sz[n] = r.s; cum[n + 1] = o.ii; });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(o.pos, 3));
  g.setAttribute('did', new THREE.BufferAttribute(o.did, 1));
  g.setAttribute('by', new THREE.BufferAttribute(o.by, 1));
  g.setIndex(new THREE.BufferAttribute(o.ii < o.idx.length ? o.idx.subarray(0, o.ii) : o.idx, 1));
  g.computeBoundingSphere();
  return { geo: g, sz, cum, bb };
}
// polygon buildings of the tiles in `list`; mesh origin at tile (gx, gz), positions Int16 in units of u, heights in dm
function polyChunk(list, gx, gz, C, G) {
  const u = C.meta.u, T = C.meta.tile, OX = gx * T, OZ = gz * T;
  const recs = bldRecords(list, C).map(r => { const t = list[r.t], wx = t.tx * T, wz = t.tz * T; return { ...r, a: t.a, sx: Math.round((wx - OX) / u), sz: Math.round((wz - OZ) / u), wx, wz }; });
  if (!recs.length) return null;
  recs.sort((p, q) => q.s - p.s);
  return polyGeo(recs, u, G);
}
// rectangular buildings → instanced unit boxes, largest first
function boxChunk(list, C, G) {
  const u = C.meta.u, T = C.meta.tile, recs = [];
  for (const t of list) { const a = t.a; for (let i = 0; i + 5 < a.length; i += 6) recs.push({ a, i, wx: t.tx * T, wz: t.tz * T, s: bldSize(a[i + 2] * a[i + 3] * u * u, a[i + 5] / 10) }); }
  if (!recs.length) return null;
  recs.sort((p, q) => q.s - p.s);
  if (!BOXBASE) BOXBASE = boxBase();
  const n = recs.length, iP = new Float32Array(n * 4), iS = new Float32Array(n * 3), iD = new Uint8Array(n), sz = new Float32Array(n);
  const bb = new Float32Array([Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]);
  recs.forEach((r, k) => {
    const a = r.a, i = r.i, x = r.wx + a[i] * u, z = r.wz + a[i + 1] * u, la = a[i + 2] * u, lb = a[i + 3] * u, ang = (a[i + 4] / 1000) * Math.PI, h = a[i + 5] / 10;
    const ca = Math.cos(ang) * 0.5, sa = Math.sin(ang) * 0.5;
    let base = Infinity;
    for (let c = 0; c < 4; c++) {
      const sx = c & 1 ? 1 : -1, sz2 = c & 2 ? 1 : -1, px = sx * la * ca - sz2 * lb * sa, pz = sx * la * sa + sz2 * lb * ca, g = hT(x + px, z + pz);
      if (g < base) base = g;
    }
    iP[k * 4] = x; iP[k * 4 + 1] = z; iP[k * 4 + 2] = base; iP[k * 4 + 3] = h;
    iS[k * 3] = la; iS[k * 3 + 1] = lb; iS[k * 3 + 2] = ang;
    const d = G ? G.at(x, z) : 255;
    iD[k] = d >= 250 ? PAL_N - 1 : d;
    sz[k] = r.s;
    const ext = (la + lb) / 2;
    if (x - ext < bb[0]) bb[0] = x - ext; if (x + ext > bb[3]) bb[3] = x + ext; if (z - ext < bb[2]) bb[2] = z - ext; if (z + ext > bb[5]) bb[5] = z + ext;
    if (base < bb[1]) bb[1] = base; if (base + h > bb[4]) bb[4] = base + h;
  });
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(BOXBASE.p, 3));
  g.setIndex(new THREE.BufferAttribute(BOXBASE.i, 1));
  g.setAttribute('iP', new THREE.InstancedBufferAttribute(iP, 4));
  g.setAttribute('iS', new THREE.InstancedBufferAttribute(iS, 3));
  g.setAttribute('iD', new THREE.InstancedBufferAttribute(iD, 1));
  g.instanceCount = n;
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3((bb[0] + bb[3]) / 2, (bb[1] + bb[4]) / 2, (bb[2] + bb[5]) / 2), Math.hypot(bb[3] - bb[0], bb[4] - bb[1], bb[5] - bb[2]) / 2 + 1);
  return { geo: g, sz, bb };
}
// a far block: only buildings of at least `thr` metres, boxes turned into 4-sided prisms; Int16 from the block corner (ox, oz)
function farPolys(tiles, boxes, ox, oz, C, G, thr = LOD.FAR_THR) {
  const u = C.meta.u, T = C.meta.tile;
  const recs = bldRecords(tiles, C, thr).map(r => { const t = tiles[r.t], wx = t.tx * T, wz = t.tz * T; return { ...r, a: t.a, sx: Math.round((wx - ox) / u), sz: Math.round((wz - oz) / u), wx, wz }; });
  for (const t of boxes) {
    const a = t.a, wx0 = t.tx * T, wz0 = t.tz * T;
    for (let i = 0; i + 5 < a.length; i += 6) {
      const s = bldSize(a[i + 2] * a[i + 3] * u * u, a[i + 5] / 10);
      if (s < thr) continue;
      const x = wx0 + a[i] * u, z = wz0 + a[i + 1] * u, la = a[i + 2] * u, lb = a[i + 3] * u, ang = (a[i + 4] / 1000) * Math.PI;
      const ca = Math.cos(ang) * 0.5, sa = Math.sin(ang) * 0.5, pts = [];
      for (const [p, q] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) pts.push(Math.round((x + p * la * ca - q * lb * sa - ox) / u), Math.round((z + p * la * sa + q * lb * ca - oz) / u));
      const enc = [a[i + 5], 0, 1, 4, pts[0], pts[1]];
      for (let k = 1; k < 4; k++) enc.push(pts[2 * k] - pts[2 * k - 2], pts[2 * k + 1] - pts[2 * k - 1]);
      recs.push({ a: enc, i: 0, sx: 0, sz: 0, wx: ox, wz: oz, s, nv: 8, ni: 30 });
    }
  }
  if (!recs.length) return null;
  recs.sort((p, q) => q.s - p.s);
  return polyGeo(recs, u, G);
}

// ---------------- flat layers by chunk ----------------
// 18 classes share one material: 0 grass, 1 park, 2 wood, 3 water (drapes); 4–8 rivers by width; 9–15 roads c 0…6; 16 rail, 17 tram.
// lv: 0 main lines, 1 minor roads, 2 water, 3 greenery. pr: depth priority (higher wins where layers overlap).
const RIVER_W = [4, 10, 24, 50, 90], RIVER_PX = [1.1, 1.5, 2.1, 2.6, 3], ROAD_W = [24, 18, 14, 11, 8, 5, 6], ROAD_PX = [2.4, 2.1, 1.8, 1.5, 1.0, 0.65, 0.8];
const riverCls = w => (w < 6 ? 0 : w < 15 ? 1 : w < 35 ? 2 : w < 70 ? 3 : 4);
function flatLv(cls) { return cls <= 2 ? 3 : cls === 3 ? 2 : cls >= 9 && cls <= 15 && cls - 9 > 3 ? 1 : 0; }
let FLAT = null;
// built on first use: colours come from COL, defined later in the bundle
function flatTable() {
  if (FLAT) return FLAT;
  FLAT = [
    { k: 'grass', col: COL.grass, w: 0, px: 0, pr: 1 }, { k: 'park', col: COL.park, w: 0, px: 0, pr: 2 }, { k: 'wood', col: COL.wood, w: 0, px: 0, pr: 3 },
    { k: 'water', col: COL.water, w: 0, px: 0, pr: 4 },
    ...RIVER_W.map((w, i) => ({ k: 'river', col: COL.river, w, px: RIVER_PX[i], pr: 5 })),
    ...ROAD_W.map((w, c) => ({ k: 'road', col: c === 6 ? '#FAFAF7' : COL.road, w, px: ROAD_PX[c], pr: 12 - c })),
    { k: 'rail', col: COL.rail, w: 3.2, px: 1.1, pr: 13 }, { k: 'tram', col: '#C2C6C8', w: 2.2, px: 0.9, pr: 13 }
  ].map((f, i) => ({ ...f, lv: flatLv(i) }));
  return FLAT;
}
// cut lines into pieces of at most maxSeg metres and polygons into triangles of at most 70 m, and file each piece
// or triangle under the chunk that holds its centre; then build one geometry per chunk ordered by level
function flatChunks(C, maxSeg = 60) {
  const T = C.meta.tile, bins = new Map();
  const bin = (x, z) => { const k = Math.floor(x / T) + ',' + Math.floor(z / T); let b = bins.get(k); if (!b) { b = { pc: [[], []], tri: [[], []], v: [], map: null, set: -1 }; bins.set(k, b); } return b; };
  const lines = [];
  C.rivers.forEach(r => lines.push([r.p, 4 + riverCls(r.w)]));
  C.roads.forEach(r => lines.push([r.p, 9 + r.c]));
  C.rails.forEach(r => lines.push([r.p, 16 + (r.c ? 1 : 0)]));
  for (const [p, cls] of lines) {
    const n = p.length / 2, lv = flatLv(cls);
    for (let i = 0; i + 1 < n; i++) {
      const ax0 = p[2 * i], az0 = p[2 * i + 1], bx0 = p[2 * i + 2], bz0 = p[2 * i + 3], len = Math.hypot(bx0 - ax0, bz0 - az0) || 1, k = Math.max(1, Math.ceil(len / maxSeg));
      for (let q = 0; q < k; q++) {
        const t0 = q / k, t1 = (q + 1) / k, ax = ax0 + (bx0 - ax0) * t0, az = az0 + (bz0 - az0) * t0, bx = ax0 + (bx0 - ax0) * t1, bz = az0 + (bz0 - az0) * t1;
        bin((ax + bx) / 2, (az + bz) / 2).pc[lv].push(ax, az, bx, bz, (q === 0 ? 1 : 0) | (q === k - 1 ? 2 : 0), cls);
      }
    }
  }
  const sets = [[C.water, 3, 90, 0.5], [C.green.grass || [], 0, 70, 0.4], [C.green.park || [], 1, 70, 0.4], [C.green.wood || [], 2, 70, 0.4]];
  sets.forEach(([polys, cls, maxEdge, lift], si) => {
    if (!polys.length) return;
    const { P, I } = drapeTris(polys, maxEdge), lv = cls === 3 ? 0 : 1;
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t], b = I[t + 1], c = I[t + 2], b0 = bin((P[2 * a] + P[2 * b] + P[2 * c]) / 3, (P[2 * a + 1] + P[2 * b + 1] + P[2 * c + 1]) / 3);
      if (b0.set !== si) { b0.set = si; b0.map = new Map(); }
      const loc = g => { let l = b0.map.get(g); if (l == null) { l = b0.v.length / 4; b0.map.set(g, l); b0.v.push(P[2 * g], P[2 * g + 1], lift, cls); } return l; };
      b0.tri[lv].push(loc(a), loc(b), loc(c));
    }
  });
  const out = new Map();
  for (const [key, b] of bins) out.set(key, flatGeo(b));
  return out;
}
function flatGeo(b) {
  const np = b.pc[0].length / 6 + b.pc[1].length / 6, nd = b.v.length / 4, nv = np * 4 + nd, ni = np * 6 + b.tri[0].length + b.tri[1].length;
  const pos = new Float32Array(nv * 3), ex = new Int8Array(nv * 4), idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  const bb = new Float32Array([Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]), lv = new Uint32Array(4);
  const grow = (x, y, z) => { if (x < bb[0]) bb[0] = x; if (x > bb[3]) bb[3] = x; if (y < bb[1]) bb[1] = y; if (y > bb[4]) bb[4] = y; if (z < bb[2]) bb[2] = z; if (z > bb[5]) bb[5] = z; };
  let v = 0, ii = 0;
  for (let L = 0; L < 2; L++) {
    const pc = b.pc[L];
    for (let j = 0; j < pc.length; j += 6) {
      const ax = pc[j], az = pc[j + 1], bx = pc[j + 2], bz = pc[j + 3], caps = pc[j + 4], cls = pc[j + 5];
      const len = Math.hypot(bx - ax, bz - az) || 1, dx = (bx - ax) / len, dz = (bz - az) / len, nx = -dz, nz = dx, capA = caps & 1, capB = (caps >> 1) & 1;
      const ha = hT(ax, az) + 0.6, hb = hT(bx, bz) + 0.6, o = v * 3;
      pos[o] = ax; pos[o + 1] = ha; pos[o + 2] = az; pos[o + 3] = ax; pos[o + 4] = ha; pos[o + 5] = az;
      pos[o + 6] = bx; pos[o + 7] = hb; pos[o + 8] = bz; pos[o + 9] = bx; pos[o + 10] = hb; pos[o + 11] = bz;
      grow(ax, ha, az); grow(bx, hb, bz);
      const off = [-dx * capA + nx, -dz * capA + nz, -dx * capA - nx, -dz * capA - nz, dx * capB + nx, dz * capB + nz, dx * capB - nx, dz * capB - nz];
      for (let e = 0; e < 4; e++) { const w = (v + e) * 4; ex[w] = Math.round(off[2 * e] * 64); ex[w + 1] = Math.round(off[2 * e + 1] * 64); ex[w + 2] = cls; ex[w + 3] = 0; }
      idx[ii++] = v; idx[ii++] = v + 2; idx[ii++] = v + 1; idx[ii++] = v + 1; idx[ii++] = v + 2; idx[ii++] = v + 3;
      v += 4;
    }
    lv[L] = ii;
  }
  const d0 = v;
  for (let k = 0; k < nd; k++) {
    const x = b.v[4 * k], z = b.v[4 * k + 1], y = hT(x, z) + b.v[4 * k + 2], o = (d0 + k) * 3;
    pos[o] = x; pos[o + 1] = y; pos[o + 2] = z; ex[(d0 + k) * 4 + 2] = b.v[4 * k + 3];
    grow(x, y, z);
  }
  for (let L = 0; L < 2; L++) { const tr = b.tri[L]; for (let j = 0; j < tr.length; j++) idx[ii++] = d0 + tr[j]; lv[2 + L] = ii; }
  // ribbons widen on screen far away: pad the box so the chunk is not culled while its lines still reach into view
  bb[0] -= 60; bb[2] -= 60; bb[3] += 60; bb[5] += 60;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('ex', new THREE.BufferAttribute(ex, 4));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3((bb[0] + bb[3]) / 2, (bb[1] + bb[4]) / 2, (bb[2] + bb[5]) / 2), Math.hypot(bb[3] - bb[0], bb[4] - bb[1], bb[5] - bb[2]) / 2);
  return { geo: g, lv, bb, nv0: lv[0] / 6 * 4 };
}
// level 0 of several chunks in one geometry (a far block's main roads, rivers and rails)
function farFlat(list) {
  let nv = 0, n = 0;
  for (const c of list) { nv += c.lv[0] / 6 * 4; n += c.lv[0]; }
  if (!n) return null;
  const pos = new Float32Array(nv * 3), ex = new Int8Array(nv * 4), idx = nv > 65535 ? new Uint32Array(n) : new Uint16Array(n);
  const bb = new Float32Array([Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]);
  let v = 0, ii = 0;
  for (const c of list) {
    const k = c.lv[0] / 6 * 4;
    if (!k) continue;
    pos.set(c.geo.attributes.position.array.subarray(0, k * 3), v * 3);
    ex.set(c.geo.attributes.ex.array.subarray(0, k * 4), v * 4);
    const src = c.geo.index.array;
    for (let j = 0; j < c.lv[0]; j++) idx[ii++] = src[j] + v;
    for (let q = 0; q < 3; q++) { bb[q] = Math.min(bb[q], c.bb[q]); bb[q + 3] = Math.max(bb[q + 3], c.bb[q + 3]); }
    v += k;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('ex', new THREE.BufferAttribute(ex, 4));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3((bb[0] + bb[3]) / 2, (bb[1] + bb[4]) / 2, (bb[2] + bb[5]) / 2), Math.hypot(bb[3] - bb[0], bb[4] - bb[1], bb[5] - bb[2]) / 2);
  return { geo: g, n, bb };
}
