// ============ level of detail: pure maths (no DOM, no THREE) ============
// CHUNK = data tile in metres; BLOCK = chunks per block side; FAR_THR = smallest building size (m) a far block keeps;
// MINOR_MPP = metres per pixel below which minor roads are drawn as geometry; K = pixels a building must span to be drawn.
const LOD = { CHUNK: 1500, BLOCK: 4, FAR_THR: 20, MINOR_MPP: 6, K: { high: 1.2, mid: 1.5, low: 2.5 } };

// metres covered by one device pixel at distance `dist` (vertical field of view `fov`, canvas height `hPx`)
function mppAt(dist, fov, hPx) { return (dist * 2 * Math.tan(fov / 2)) / hPx; }
// distance at which one device pixel covers `mpp` metres
function switchDist(mpp, fov, hPx) { return (mpp * hPx) / (2 * Math.tan(fov / 2)); }

// number of leading items of a descending array that are ≥ thr
function prefixCount(szDesc, thr) {
  let lo = 0, hi = szDesc.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (szDesc[m] >= thr) lo = m + 1; else hi = m; }
  return lo;
}

// distance from a point to an axis-aligned box [x0, y0, z0, x1, y1, z1]
function boxDist(px, py, pz, bb) {
  const dx = Math.max(bb[0] - px, 0, px - bb[3]), dy = Math.max(bb[1] - py, 0, py - bb[4]), dz = Math.max(bb[2] - pz, 0, pz - bb[5]);
  return Math.hypot(dx, dy, dz);
}

// visual size of a building: footprint side or height, whichever is larger
function bldSize(area, h) { return Math.max(Math.sqrt(Math.max(0, area)), h); }

// how much of a chunk's flat layer to draw: 0 main roads, 1 + minor roads, 2 + water, 3 + greenery
function flatLevel(mpp, drapeMpp, satLens) {
  if (mpp >= Math.max(LOD.MINOR_MPP, drapeMpp)) return 0;
  if (mpp >= drapeMpp) return 1;
  return satLens ? 2 : 3;
}

// distances over which the ground texture fades out in front of the geometry that replaces it
function fadeRange(D) { return [0.6 * D, 0.9 * D]; }
