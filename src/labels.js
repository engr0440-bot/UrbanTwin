// ============ district labels: where in a district a label may stand, and how all of them share the screen ============
// Pure functions; the engine projects the places, measures the labels and writes the result to the page.

// Places inside a district for its label: the middle first, then others away from the border and from each other, nearest
// to the middle first. inside(x, z): is this point in the district; box: its extent; metres.
function labelSpots(inside, [x0, z0, x1, z1], mid, n = 10) {
  const N = 22, sx = (x1 - x0) / N, sz = (z1 - z0) / N, yes = [], no = [];
  for (let r = -1; r <= N; r++) for (let c = -1; c <= N; c++) { const p = [x0 + (c + 0.5) * sx, z0 + (r + 0.5) * sz]; (inside(p[0], p[1]) ? yes : no).push(p); }
  if (!yes.length) return [mid];
  const far = (p, list) => { let m = Infinity; for (let i = 0; i < list.length; i++) { const dx = p[0] - list[i][0], dz = p[1] - list[i][1], d = dx * dx + dz * dz; if (d < m) m = d; } return Math.sqrt(m); };
  const room = yes.map(p => far(p, no)), least = 0.06 * Math.hypot(x1 - x0, z1 - z0), wide = 0.4 * Math.max(...room);
  // the middle of a bent district may lie outside it or on a small island of its own: then the roomy place nearest to it
  const best = f => { let k = 0, v = -Infinity; for (let i = 0; i < yes.length; i++) { const q = f(yes[i], i); if (q > v) { v = q; k = i; } } return k; };
  const spots = [inside(mid[0], mid[1]) && far(mid, no) > wide ? mid : yes[best((p, i) => (room[i] < wide ? -1e9 : 0) + 2 * room[i] - far(p, [mid]))]];
  while (spots.length < n) {
    const f = (p, i) => Math.min(far(p, spots), 4 * room[i]), k = best(f);
    if (f(yes[k], k) < least) break;
    spots.push(yes[k]);
  }
  return [spots[0], ...spots.slice(1).sort((a, b) => far(a, [spots[0]]) - far(b, [spots[0]]))];
}

// Lays the labels out so that none lies over another one, over the buttons or past the edge of the clear map. Every district
// gets at least its value, and as many as possible get their name; beside a chosen district the others show their name or
// nothing. A label keeps its place as long as it just fits there; when its name no longer does, the value alone stays; when
// that does not fit either, it fades and comes up at another place of its district, with room to spare, so that it lasts.
// Once the map is at rest all labels are laid out anew if that shows more.
// list, the most important first: { at: places in px (null: out of sight), w, h: size, sw: width of the value alone,
//   on: the chosen district, k: the place it stands at (−1: hidden), sm: only the value is shown, t: when that changed };
//   k, sm, t and box are set here. boxes: what to keep off; area: the clear map; me: the person's own mark, labels stand
// above it. how: 'rest' (the map stands still), 'slow' (it circles by itself), 'move' (a person moves it).
// Returns true while something is still to be done though the map stands still.
const LAB = { FADE: 180, GROW: 1200, SLOW: 2500, MOVE: 8000, KEEP: [1, 1], GAP: [6, 4], TAKE: [16, 10], FAR: 60, OUT: 2 };
function layLabels(list, boxes, area, now, how, me) {
  const rest = how === 'rest', over = (a, b, x, y) => a[0] < b[2] + x && a[2] > b[0] - x && a[1] < b[3] + y && a[3] > b[1] - y;
  const fit = (l, k, sm, placed, gap) => {
    const q = l.at[k];
    if (!q) return null;
    const w = (sm ? l.sw : l.w) / 2, r = [q[0] - w, q[1] - l.h / 2, q[0] + w, q[1] + l.h / 2];
    if (me && over(r, me, 0, 0)) { r[1] = me[1] - 6 - l.h; r[3] = me[1] - 6; }
    return r[0] >= area[0] && r[1] >= area[1] && r[2] <= area[2] && r[3] <= area[3] && !boxes.some(p => over(r, p, 4, 4)) && !placed.some(p => p !== l.box && over(r, p, gap[0], gap[1])) ? r : null;
  };
  // a value without its name says enough on the whole city; beside a chosen district it only confuses
  const chosen = list.some(l => l.on), bare = l => l.on || !chosen;
  const find = (l, sm, placed, gap) => { if (!sm || bare(l)) for (let k = 0; k < l.at.length; k++) { const r = fit(l, k, sm, placed, gap); if (r) return { k, sm, r }; } return null; };
  // the roomiest place, where a label will last the longest while the map moves
  const room = (r, placed) => placed.reduce((m, p) => (p === null ? m : Math.min(m, Math.max(r[0] - p[2], p[0] - r[2], r[1] - p[3], p[1] - r[3]))), LAB.FAR);
  const roomy = (l, sm, placed, gap) => {
    let best = null, v = -1;
    if (!sm || bare(l)) for (let k = 0; k < l.at.length; k++) { const r = fit(l, k, sm, placed, gap), q = r ? room(r, placed.filter(p => p !== l.box)) - LAB.OUT * k : -1; if (r && q > v) { v = q; best = { k, sm, r }; } }
    return best;
  };
  const hide = (l, plan) => { l.k = -1; l.t = now; l.plan = plan; l.box = null; };
  const show = (l, o) => { l.k = o.k; l.sm = o.sm; l.t = now; l.plan = null; l.box = o.r; };
  let placed = [], again = false;

  // the labels that can stay where they are
  for (const l of list) {
    l.box = null;
    if (l.k < 0) continue;
    if (!l.sm || bare(l)) l.box = fit(l, l.k, l.sm, placed, LAB.KEEP);
    if (!l.box && !l.sm && bare(l)) { l.box = fit(l, l.k, true, placed, LAB.KEEP); if (l.box) { l.sm = true; l.t = now; } }
    if (l.box) placed.push(l.box); else hide(l, null);
  }
  const seen = list.filter(l => l.box || find(l, bare(l), [], LAB.GAP)), tight = l => l.box && !fit(l, l.k, l.sm, placed, LAB.GAP);
  const lacks = () => seen.some(l => !l.box || l.sm || tight(l)), first = list.every(l => l.k < 0 && now - l.t >= LAB.FADE);

  // all of them anew: several orders are tried, and the best is taken if it is clearly better than what stands now
  if ((rest || first) && lacks()) {
    // a district without a label is the worst; names count more than values, the middle of a district a little more than its sides
    const worth = (l, o) => (!o ? -20 : (o.sm ? 6 : l.on ? 100 : 10) - 0.1 * o.k);
    const lead = seen.filter(l => l.on), others = seen.filter(l => !l.on);
    let best = null, seed = 7;
    const plan = (order, values) => {
      const put = [], got = new Map(), set = (l, o) => { if (o) { got.set(l, o); put.push(o.r); } return !!o; };
      for (const l of order) if (values && !l.on) set(l, find(l, true, put, LAB.GAP)); else set(l, find(l, false, put, LAB.GAP)) || set(l, find(l, true, put, LAB.GAP));
      if (values) for (const l of order) { const o = got.get(l); if (o && o.sm) { put.splice(put.indexOf(o.r), 1); set(l, find(l, false, put, LAB.GAP)) || put.push(o.r); } }
      const v = seen.reduce((a, l) => a + worth(l, got.get(l)), 0);
      if (!best || v > best.v) best = { v, got };
    };
    const stand = placed; placed = [];
    const boxOf = new Map(seen.map(l => [l, l.box])), cur = seen.reduce((a, l) => a + worth(l, l.box ? l : null) - (l.box && !fit(l, l.k, l.sm, stand, LAB.GAP) ? 3 : 0), 0);
    for (const l of seen) l.box = null;
    for (let n = 0; n < 12; n++) {
      const order = [...lead, ...(n < 2 ? (n ? others.slice().reverse() : others) : others.map(l => [(seed = (seed * 16807) % 2147483647), l]).sort((a, b) => a[0] - b[0]).map(x => x[1]))];
      plan(order, false); plan(order, true);
    }
    for (const l of seen) l.box = boxOf.get(l);
    if (best.v > cur + 2) {
      const moves = seen.filter(l => { const o = best.got.get(l); return l.box ? !o || l.k !== o.k || l.sm !== o.sm : !!o; });
      if (!first && moves.some(l => now - l.t < (l.box ? LAB.GROW : LAB.FADE))) again = true;
      else {
        const leave = moves.filter(l => l.box && (!best.got.get(l) || best.got.get(l).k !== l.k));
        for (const l of moves) if (leave.includes(l) || (leave.length && !l.box)) hide(l, best.got.get(l)); else show(l, best.got.get(l));
      }
    }
    placed = list.filter(l => l.box).map(l => l.box);
  }

  // the places kept for labels that are still fading, then the rest one by one
  const kept = new Map();
  for (const l of list) if (!l.box && l.plan) { const r = fit(l, l.plan.k, l.plan.sm, placed, LAB.GAP); if (r) { kept.set(l, r); placed.push(r); } }
  const gap = rest ? LAB.GAP : LAB.TAKE;
  for (const l of list) {
    if (l.box) {
      if (how !== 'slow' || !l.sm || now - l.t < LAB.SLOW) continue;
      // its name comes back, here or, after a fade, at another place of the district
      const r = fit(l, l.k, false, placed, gap), o = r ? { k: l.k, sm: false, r } : now - l.t > LAB.MOVE ? roomy(l, false, placed, gap) : null;
      if (r) { placed.splice(placed.indexOf(l.box), 1, r); show(l, o); } else if (o) { placed.splice(placed.indexOf(l.box), 1); hide(l, o); }
      continue;
    }
    if (now - l.t < LAB.FADE) { again = again || seen.includes(l); continue; }
    const r = kept.get(l);
    if (r) { show(l, { k: l.plan.k, sm: l.plan.sm, r }); continue; }
    const pick = rest ? find : roomy, o = pick(l, false, placed, gap) || pick(l, true, placed, gap);
    if (o) { show(l, o); placed.push(o.r); }
  }
  return again || (!rest && lacks());
}
