// ============ gestures: pure maths for map-style touch, wheel and tilt limits (no DOM, no THREE) ============
const GEST = {
  DECIDE_PX: 12,                    // finger travel before a two-finger gesture is classified
  TILT_DIST: 0.05, TILT_ANG: (5 * Math.PI) / 180,   // a tilt keeps finger spacing within 5% and their angle within 5°
  ROT_START: (12 * Math.PI) / 180,  // a pinch turns the map only after the fingers have turned 12° together
  NOTCH: 1.3,                       // camera distance factor per wheel notch (deltaY 100)
  DBL_MS: 300, DBL_PX: 25,          // double tap: second tap within 300 ms and 25 px
  TWO_MS: 300,                      // two fingers that land within 300 ms are one gesture, even if one lands beside the map
  D_MIN: 180, D_MAX: 75000,         // camera distance to the ground point in the middle of the screen, metres: closer than
                                    // this a phone shows a bare patch of ground, on which no movement can be seen
  GIVE: 0.18, GLIDE: 0.003,         // how far the map gives past those limits; the fastest glide after a pinch, per ms
  P_NEAR: (77 * Math.PI) / 180, P_FAR: (57 * Math.PI) / 180,   // steepest tilt near the ground and far away
  CAM_MIN: 15,                      // camera stays at least this high above the terrain, metres
  EDGE: 800                         // the middle of the map can go this far past the city, metres
};

const fingerAngle = p => Math.atan2(p[1][1] - p[0][1], p[1][0] - p[0][0]);
const fingerDist = p => Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]);

// a: finger positions when the gesture started, b: positions now → 'tilt', 'pinch' or null while undecided
function classifyTwo(a, b) {
  const m0 = Math.hypot(b[0][0] - a[0][0], b[0][1] - a[0][1]), m1 = Math.hypot(b[1][0] - a[1][0], b[1][1] - a[1][1]);
  if (Math.max(m0, m1) < GEST.DECIDE_PX) return null;
  const d0 = fingerDist(a), d1 = fingerDist(b);
  let da = fingerAngle(b) - fingerAngle(a);
  while (da > Math.PI) da -= 2 * Math.PI;
  while (da < -Math.PI) da += 2 * Math.PI;
  const dx = (b[0][0] + b[1][0] - a[0][0] - a[1][0]) / 2, dy = (b[0][1] + b[1][1] - a[0][1] - a[1][1]) / 2;
  const together = Math.abs(d1 - d0) / Math.max(1, d0) < GEST.TILT_DIST && Math.abs(da) < GEST.TILT_ANG && Math.abs(dy) > 2 * Math.abs(dx);
  return together ? 'tilt' : 'pinch';
}

// change between two consecutive two-finger samples: scale = old/new finger distance (multiplies the camera
// distance), rot = turn of the finger pair, (cx, cy) = midpoint now, (dx, dy) = midpoint travel
function pinchDelta(a, b) {
  let rot = fingerAngle(b) - fingerAngle(a);
  while (rot > Math.PI) rot -= 2 * Math.PI;
  while (rot < -Math.PI) rot += 2 * Math.PI;
  const cx = (b[0][0] + b[1][0]) / 2, cy = (b[0][1] + b[1][1]) / 2;
  return { scale: fingerDist(a) / Math.max(1, fingerDist(b)), rot, cx, cy, dx: cx - (a[0][0] + a[1][0]) / 2, dy: cy - (a[0][1] + a[1][1]) / 2 };
}

// camera distance factor for one wheel event; ctrlKey marks a trackpad pinch
function wheelScale(deltaY, deltaMode, ctrlKey) {
  const px = deltaY * (deltaMode === 1 ? 33 : deltaMode === 2 ? 800 : 1);
  return ctrlKey ? Math.exp(px * 0.01) : Math.pow(GEST.NOTCH, px / 100);
}

// the convex hull of [x, height, z] points: all that matters for how far an outline reaches on the screen
function hull(pts) {
  const p = pts.slice().sort((a, b) => a[0] - b[0] || a[2] - b[2]).filter((q, i, l) => !i || q[0] !== l[i - 1][0] || q[2] !== l[i - 1][2]);
  if (p.length < 3) return p;
  const half = list => { const h = []; for (const q of list) { while (h.length > 1) { const a = h[h.length - 2], b = h[h.length - 1]; if ((b[0] - a[0]) * (q[2] - a[2]) - (b[2] - a[2]) * (q[0] - a[0]) > 0) break; h.pop(); } h.push(q); } h.pop(); return h; };
  return [...half(p), ...half(p.reverse())];
}
// The closest view, north up and tilted by p, in which every point of an outline stands inside the clear part of the
// screen, `m` px from its edges, and the outline as seen (nearer parts look larger) is in the middle of it.
// pts: [x, height, z] in metres; W, H: the screen, px; t2: tan(half the vertical field of view); off: margins the bars cover.
function fitOutline(pts, { W, H, t2, off }, p, m) {
  const c = Math.cos(p), n = Math.sin(p), L = off.l + m, R = Math.max(L + 60, W - off.r - m), T = off.t + m, B = Math.max(T + 60, H - off.b - m);
  const box = [1e12, -1e12, 1e12, -1e12];
  for (const [x, , z] of pts) { box[0] = Math.min(box[0], x); box[1] = Math.max(box[1], x); box[2] = Math.min(box[2], z); box[3] = Math.max(box[3], z); }
  const v = { x: (box[0] + box[1]) / 2, z: (box[2] + box[3]) / 2, d: 2 * Math.hypot(box[1] - box[0], box[3] - box[2]) };
  for (let k = 0; k < 24; k++) {
    let l = 1e9, t = 1e9, r = -1e9, b = -1e9;
    for (const [x, y, z] of pts) {
      const Z = z - v.z, q = H / 2 / (Math.max(v.d * 0.2, v.d - y * c - Z * n) * t2), X = W / 2 + (x - v.x) * q, Y = H / 2 - (y * n - Z * c) * q;
      if (X < l) l = X; if (X > r) r = X; if (Y < t) t = Y; if (Y > b) b = Y;
    }
    const s = Math.max((r - l) / (R - L), (b - t) / (B - T)), mpp = (2 * v.d * t2) / H;
    v.x += ((l + r - L - R) / 2) * mpp; v.z += (((t + b - T - B) / 2) * mpp) / c;
    v.d *= s;
    if (Math.abs(s - 1) < 1e-4 && Math.abs(l + r - L - R) < 0.5 && Math.abs(t + b - T - B) < 0.5) break;
  }
  return v;
}

// steepest allowed tilt (from straight down) for a camera distance
function tiltLimit(d) {
  const t = Math.min(1, Math.max(0, Math.log(d / 1000) / Math.log(30)));
  return GEST.P_NEAR + (GEST.P_FAR - GEST.P_NEAR) * t;
}
