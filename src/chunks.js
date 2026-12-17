// ============ chunk geometry: buildings and flat layers, built per 1.5 km chunk ============
const earcut = THREE.earcut;
// triangulate polygons, split large triangles and lift them onto the terrain
function drapeGeo(polys, maxEdge = 70, lift = 0.4) {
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
