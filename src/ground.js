// ============ ground texture: the far view's streets, greenery and water painted once per city ============
// RGBA over the city boundary box + 500 m: R greenery shade (grass 85, park 170, wood 255), G greenery cover,
// B water cover, A streets. Written as a generator so loading can spread the painting over several frames.
function* groundSteps(C, maxPx = 2048) {
  const rings = C.region.length ? C.region.map(p => p[0]) : null;
  const [rx0, rz0, rx1, rz1] = rings ? ringsBBox(rings) : C.bbox;
  const x0 = rx0 - 500, z0 = rz0 - 500, x1 = rx1 + 500, z1 = rz1 + 500;
  const texel = Math.max(x1 - x0, z1 - z0) / maxPx;
  const W = Math.max(1, Math.round((x1 - x0) / texel)), H = Math.max(1, Math.round((z1 - z0) / texel));
  const cv = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(W, H) : Object.assign(document.createElement('canvas'), { width: W, height: H });
  const g = cv.getContext('2d', { willReadFrequently: true });
  const data = new Uint8Array(W * H * 4);
  g.setTransform(1 / texel, 0, 0, 1 / texel, -x0 / texel, -z0 / texel);
  const clear = () => { g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.restore(); };
  // canvases draw lazily: reading one pixel makes the batch actually render inside this slice
  const flush = () => g.getImageData(0, 0, 1, 1);
  const fill = function* (polys, shade) {
    g.fillStyle = `rgb(${shade},${shade},${shade})`;
    let k = 0;
    for (const p of polys) {
      g.beginPath();
      for (const r of p) { for (let i = 0; i < r.length; i += 2) i ? g.lineTo(r[i], r[i + 1]) : g.moveTo(r[i], r[i + 1]); g.closePath(); }
      g.fill('evenodd');
      if (++k % 120 === 0) { flush(); yield; }
    }
    flush();
    yield;
  };
  // copy one channel out of the canvas, 48 rows at a time
  const take = function* (ch) {
    for (let y = 0; y < H; y += 48) {
      const h = Math.min(48, H - y), im = g.getImageData(0, y, W, h).data;
      for (let i = 0, j = y * W * 4 + ch; i < im.length; i += 4, j += 4) data[j] = im[i];
      yield;
    }
  };
  const green = C.green || {}, all = [...(green.grass || []), ...(green.park || []), ...(green.wood || [])];
  clear(); yield* fill(green.grass || [], 85); yield* fill(green.park || [], 170); yield* fill(green.wood || [], 255); yield* take(0);
  clear(); yield* fill(all, 255); yield* take(1);
  clear(); yield* fill(C.water, 255); yield* take(2);
  clear();
  g.strokeStyle = '#fff'; g.lineCap = 'round'; g.lineJoin = 'round';
  const roads = C.roads.slice().sort((a, b) => b.c - a.c);
  for (let k = 0; k < roads.length; k++) {
    const r = roads[k], p = r.p;
    g.lineWidth = Math.max(ROAD_W[r.c], 1.2 * texel);
    g.beginPath();
    for (let i = 0; i < p.length; i += 2) i ? g.lineTo(p[i], p[i + 1]) : g.moveTo(p[i], p[i + 1]);
    g.stroke();
    if (k % 600 === 599) { flush(); yield; }
  }
  flush();
  yield;
  yield* take(3);
  const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.colorSpace = THREE.NoColorSpace; tex.flipY = false;
  tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return { tex, data, bounds: [x0, z0, x0 + W * texel, z0 + H * texel], texel, W, H };
}
function buildGround(C, maxPx = 2048) {
  const it = groundSteps(C, maxPx);
  for (;;) { const r = it.next(); if (r.done) return r.value; }
}
// RGBA of the ground texture at a world point (zeros outside)
function groundSample(G, x, z) {
  const c = Math.floor((x - G.bounds[0]) / G.texel), r = Math.floor((z - G.bounds[1]) / G.texel);
  if (c < 0 || r < 0 || c >= G.W || r >= G.H) return [0, 0, 0, 0];
  const i = (r * G.W + c) * 4;
  return [G.data[i], G.data[i + 1], G.data[i + 2], G.data[i + 3]];
}
