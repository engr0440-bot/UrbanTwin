// ============ gestures: pure maths for map-style touch, wheel and tilt limits (no DOM, no THREE) ============
const GEST = {
  DECIDE_PX: 12,                    // finger travel before a two-finger gesture is classified
  TILT_DIST: 0.05, TILT_ANG: (5 * Math.PI) / 180,   // a tilt keeps finger spacing within 5% and their angle within 5°
  TILT_BOTH: 0.5,                   // and moves both fingers: the slower one at least half as far as the other
  ROT_START: (12 * Math.PI) / 180,  // a pinch turns the map only after the fingers have turned 12° together
  NOTCH: 1.3,                       // camera distance factor per wheel notch (deltaY 100)
  DBL_MS: 300, DBL_PX: 25,          // double tap: second tap within 300 ms and 25 px
  D_MIN: 40, D_MAX: 75000,          // camera distance to the ground point in the middle of the screen, metres
  P_NEAR: (77 * Math.PI) / 180, P_FAR: (57 * Math.PI) / 180,   // steepest tilt near the ground and far away
  CAM_MIN: 15                       // camera stays at least this high above the terrain, metres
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
  // one finger that starts first moves the midpoint too: with the fingers far apart that is a pinch, not a tilt
  const both = Math.min(m0, m1) >= GEST.TILT_BOTH * Math.max(m0, m1);
  const together = both && Math.abs(d1 - d0) / Math.max(1, d0) < GEST.TILT_DIST && Math.abs(da) < GEST.TILT_ANG && Math.abs(dy) > 2 * Math.abs(dx);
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

// steepest allowed tilt (from straight down) for a camera distance
function tiltLimit(d) {
  const t = Math.min(1, Math.max(0, Math.log(d / 1000) / Math.log(30)));
  return GEST.P_NEAR + (GEST.P_FAR - GEST.P_NEAR) * t;
}
