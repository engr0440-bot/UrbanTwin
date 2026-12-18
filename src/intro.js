/* intro: the logo's two halves lock together, then 18 lines leave its outer corners at the same moment. Eight land on
   rooftops and pour out the outlines of a small isometric city around the logo, two lay the ground line, two the street,
   and the rest wind away past the screen edges. Then the city comes alive in the colours of the app's layers: trees
   (greenery), a sun (heat), smoke from a works (air), clouds and wind (weather), stops and a bus (transit). The wordmark
   rises in under the street; when the app is ready the logo and the wordmark fly to the top bar.
   The halves and the wordmark move by transform and opacity on the compositor; the lines and the city are drawn on a
   canvas by a worker. Neither needs the page's main thread, which is busy compiling the app and decoding the city at
   that moment, so the motion stays smooth. Without a worker that can draw, the same renderer runs on the page.
   This script runs before the app, inline in the page; it keeps to ES5. */
(function () {
  var I = document.getElementById('intro');
  if (!I) return;
  if (window.__UT_NOINTRO) { I.parentNode.removeChild(I); return; }
  // the lines start at T0 and the last rays are out at T0 + DUR; the whole scene is drawn by SCENE and held for HOLD
  var T0 = 420, DUR = 1880, SCENE = 3000, HOLD = 400;
  var still = matchMedia('(prefers-reduced-motion: reduce)').matches || !I.animate;
  // st: shared with the app (ui.js) and the tests; end is the earliest moment the app may take over
  var st = window.__utIntro = { t0: performance.now(), skip: 0, end: still ? 1200 : SCENE + HOLD, alive: false };
  var W = innerWidth, H = innerHeight, h = Math.max(96, Math.min(168, Math.min(W, H) * 0.2)), k = h / 96, w = 79 * k;
  // the logo in the middle of the screen: the city rises over it and the wordmark comes under it, so the finished
  // picture sits about the middle too
  var x0 = Math.round((W - w) / 2), y0 = Math.round(H * 0.5 - h / 2), lg = I.querySelector('.ilogo');
  lg.style.left = x0 + 'px'; lg.style.top = y0 + 'px'; lg.style.width = w + 'px'; lg.style.height = h + 'px';
  // under the logo: the ground line through its base, the street, the wordmark, the loading line
  var yg = y0 + 90.5 * k, ys = yg + Math.max(16, 0.18 * h), fw = Math.round(Math.max(26, Math.min(42, 0.26 * h)));
  // the wordmark's line box is the page's (1.5 em, like the top bar's wordmark, so it lands on it box on box); the
  // letters sit max(16, 0.2 h) under the street
  var wm = I.querySelector('.iwm'), wt = Math.round(ys + Math.max(16, 0.2 * h) - 0.15 * fw);
  wm.style.top = wt + 'px'; wm.style.fontSize = fw + 'px';
  I.querySelector('.itx').style.top = Math.round(wt + 1.5 * fw + Math.max(4, 0.03 * h)) + 'px';
  var skip = function () { st.skip = 1; if (window.__utIntroEnd) window.__utIntroEnd(true); };
  I.addEventListener('click', skip);
  addEventListener('keydown', function kd(e) {
    if (!document.getElementById('intro')) { removeEventListener('keydown', kd); return; }
    if (!/^(Shift|Control|Alt|Meta)$/.test(e.key)) skip();
  });
  // safety net: never leave the page covered if the app does not start
  setTimeout(function () {
    var i = document.getElementById('intro');
    if (i && !window.__utIntroEnd) { if (st.kill) st.kill(); i.parentNode.removeChild(i); }
  }, 30000);
  if (still) return;

  // on the intro's own clock, like the lines, even when the first frame comes late
  var clock = function (a) { try { a.startTime = st.t0; } catch (e) { /* the browser starts it with the first frame */ } };
  // the halves slide in along the isometric axis, cyan U from below left, green T from above right, and lock
  var c = 0.8660254, dj = 0.3 * h;
  [].forEach.call(lg.children, function (sv) {
    var sg = sv.getAttribute('class') === 'lt' ? 1 : -1;
    clock(sv.animate([{ transform: 'translate(' + (sg * c * dj).toFixed(1) + 'px,' + (-sg * 0.5 * dj).toFixed(1) + 'px)', opacity: 0 }, { opacity: 1, offset: 0.5 }, { transform: 'translate(0px,0px)', opacity: 1 }],
      { duration: 520, easing: 'cubic-bezier(.2,.9,.25,1)', fill: 'both' }));
  });
  // the wordmark rises in once the city stands
  clock(wm.animate([{ transform: 'translateY(' + Math.round(0.35 * fw) + 'px)', opacity: 0 }, { transform: 'translateY(0px)', opacity: 1 }],
    { duration: 600, delay: SCENE - 650, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'both' }));

  // the lines and the city
  var dpr = Math.min(2, window.devicePixelRatio || 1), cv = document.createElement('canvas');
  cv.className = 'ilines';
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  cv.style.transformOrigin = Math.round(x0 + w / 2) + 'px ' + Math.round(yg) + 'px';
  I.insertBefore(cv, wm);
  var cfg = { W: W, H: H, dpr: dpr, k: k, x0: x0, y0: y0, yg: yg, ys: ys, T0: T0, DUR: DUR, SCENE: SCENE, t0: (performance.timeOrigin || 0) + st.t0 };
  var got = function (m) {
    if (m.info) st.info = m.info;
    if (m.seeked) { var f = st.onseek; st.onseek = null; if (f) f(m.seeked); }
    if (m.frames) { var g = st.onframes; st.onframes = null; if (g) g(m.frames); }
    if (m.done) st.alive = false;
  };
  // for the tests: draw the frame at t ms (and stay there), and the times of the frames drawn so far
  st.seek = function (t) { return new Promise(function (r) { st.onseek = r; st.send({ seek: t }); }); };
  st.frames = function () { return new Promise(function (r) { st.onframes = r; st.send({ frames: 1 }); }); };
  var onPage = function (canvas) {
    var hd = utLines(got);
    st.worker = false; st.alive = true; st.send = hd;
    st.kill = function () { hd({ stop: 1 }); st.alive = false; };
    cfg.canvas = canvas;
    hd(cfg);
  };
  var wk = null, url = null;
  try {
    if (!cv.transferControlToOffscreen || !window.Worker || !window.Blob) throw 0;
    url = URL.createObjectURL(new Blob(['var h=(' + utLines + ')(function(m){postMessage(m)});onmessage=function(e){h(e.data)};'], { type: 'text/javascript' }));
    wk = new Worker(url);
    var oc = cv.transferControlToOffscreen();
    wk.onmessage = function (e) { got(e.data); };
    // a worker that cannot run after all: the page draws instead, on a fresh canvas
    wk.onerror = function () {
      wk.terminate();
      var c2 = cv.cloneNode();
      if (cv.parentNode) cv.parentNode.replaceChild(c2, cv);
      cv = c2;
      onPage(cv);
    };
    cfg.canvas = oc;
    wk.postMessage(cfg, [oc]);
    st.worker = true; st.alive = true;
    st.send = function (m) { wk.postMessage(m); };
    st.kill = function () { wk.terminate(); URL.revokeObjectURL(url); st.alive = false; };
  } catch (e) {
    if (wk) wk.terminate();
    onPage(cv);
  }
  st.ms = Math.round(performance.now() - st.t0);

  // the renderer: geometry and drawing in one self-contained function, so a worker can run its source text.
  // Every frame is a function of the time since the intro began, so any moment can be drawn on demand.
  function utLines(post) {
    var C, ctx, h, lw, w0, ease, easeB, stop = 0, frames = [], L = [], B = [], D = [], Tr = [];
    var raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : function (f) { return setTimeout(f, 16); };
    var now = function () { return (performance.timeOrigin || 0) + performance.now(); };
    var PI = Math.PI, rad = PI / 180, TN = Math.tan(30 * rad);
    var len = function (x, y) { return Math.sqrt(x * x + y * y); };
    var c01 = function (v) { return v < 0 ? 0 : v > 1 ? 1 : v; };
    var out3 = function (u) { u = 1 - c01(u); return 1 - u * u * u; };
    var io2 = function (u) { u = c01(u); return u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) * (1 - u); };
    var back = function (u) { u = c01(u) - 1; return 1 + 2.2 * u * u * u + 1.2 * u * u; };
    // colours: the logo's cyan and green for the city, the app layers' colours for what lives in it
    var CY = '4,205,245', GR = '5,222,120', TREE = '44,122,75', SUN = '232,131,58', SMOKE = '140,118,100', SKY = '107,117,128', BUS = '43,87,163';
    // the progress curve cubic-bezier(x1, y1, x2, y2)
    var bez = function (x1, y1, x2, y2) {
      var cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx, cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
      var X = function (t) { return ((ax * t + bx) * t + cx) * t; };
      return function (x) {
        if (x <= 0) return 0;
        if (x >= 1) return 1;
        var lo = 0, hi = 1, t = x, i;
        for (i = 0; i < 30; i++) { t = (lo + hi) / 2; if (X(t) < x) lo = t; else hi = t; }
        return ((ay * t + by) * t + cy) * t;
      };
    };
    // the share of time u at which the curve f reaches the share of progress v
    var inv = function (f, v) { var lo = 0, hi = 1, m, i; for (i = 0; i < 30; i++) { m = (lo + hi) / 2; if (f(m) < v) lo = m; else hi = m; } return hi; };
    // where the lines start: the 8 outer corners of the logo (in its 79 x 96 drawing). Each corner sends 2-3 lines
    // outward, inside the angle its two edges leave open; the U sends cyan lines, the T green
    var P = [[18.5, 16.5, -90, 1], [18.5, 16.5, -112, 1], [5, 24.3, -128, 1], [5, 24.3, -150, 1], [5, 24.3, -172, 1], [5, 78.1, 165, 1], [5, 78.1, 140, 1], [26.5, 90.5, 112, 1], [26.5, 90.5, 90, 1],
      [52, 90.5, 90, 0], [52, 90.5, 68, 0], [74, 77.8, 52, 0], [74, 77.8, 30, 0], [74, 77.8, 8, 0], [74, 13.6, -15, 0], [74, 13.6, -40, 0], [60, 5.5, -68, 0], [60, 5.5, -90, 0]];
    // what each line becomes: a tower (side, rank from the logo outward), the ground or the street (side), or a ray
    var ROLE = { 1: ['t', -1, 0], 4: ['t', -1, 1], 3: ['t', -1, 2], 2: ['t', -1, 3], 16: ['t', 1, 0], 14: ['t', 1, 1], 15: ['t', 1, 2], 13: ['t', 1, 9],
      5: ['g', -1], 12: ['g', 1], 6: ['s', -1], 11: ['s', 1] };
    // the towers from the logo outward: width (share of the logo's width), wall height (share of its height), kind
    var TOWERS = { '-1': [[0.40, 1.20, 'plain'], [0.34, 0.85, 'plain'], [0.46, 0.98, 'setback'], [0.36, 0.70, 'plain']],
      '1': [[0.40, 1.42, 'mast'], [0.32, 0.90, 'plain'], [0.38, 1.18, 'plain'], [0.60, 0.50, 'works']] };
    var GAPS = [0.10, 0.07, 0.09, 0.07];

    // ---------- paths ----------
    // point and heading at arc length s; before the start, back along the first heading
    var at = function (l, s) {
      var e = l.xs.length - 1, f, q, r, a;
      if (s <= 0) return [l.xs[0] + Math.cos(l.a0) * s, l.ys[0] + Math.sin(l.a0) * s, l.a0];
      f = s / l.ds; q = Math.floor(f);
      if (q >= e) { r = s - e * l.ds; a = l.th[e]; return [l.xs[e] + Math.cos(a) * r, l.ys[e] + Math.sin(a) * r, a]; }
      f -= q;
      return [l.xs[q] + (l.xs[q + 1] - l.xs[q]) * f, l.ys[q] + (l.ys[q + 1] - l.ys[q]) * f, l.th[q + 1]];
    };
    // a polyline resampled at an even step of about 3 px, with its headings (unwrapped)
    function sample(px, py, a0) {
      var n = px.length, cl = [0], i, j = 1, T, m, ds, s, f, x, y, a, xs = [px[0]], ys = [py[0]], th = [a0];
      for (i = 1; i < n; i++) cl.push(cl[i - 1] + len(px[i] - px[i - 1], py[i] - py[i - 1]));
      T = cl[n - 1]; m = Math.max(1, Math.round(T / 3)); ds = T / m;
      for (i = 1; i <= m; i++) {
        s = Math.min(T, i * ds);
        while (j < n - 1 && cl[j] < s) j++;
        f = (s - cl[j - 1]) / ((cl[j] - cl[j - 1]) || 1);
        x = px[j - 1] + (px[j] - px[j - 1]) * f; y = py[j - 1] + (py[j] - py[j - 1]) * f;
        a = Math.atan2(y - ys[i - 1], x - xs[i - 1]);
        while (a - th[i - 1] > PI) a -= 2 * PI;
        while (a - th[i - 1] < -PI) a += 2 * PI;
        xs.push(x); ys.push(y); th.push(a);
      }
      return { xs: xs, ys: ys, th: th, ds: ds, T: T };
    }
    // a curve that leaves p0 along heading a0 and arrives at p3 moving along d3, with one damped S-wave along it (zero
    // at both ends, so the start and the arrival keep their direction); run: straight points after the arrival
    function curve(p0, a0, p3, d3, c1, c2, A, run) {
      var p1 = [p0[0] + Math.cos(a0) * c1, p0[1] + Math.sin(a0) * c1], p2 = [p3[0] - d3[0] * c2, p3[1] - d3[1] * c2];
      var N = 180, px = [], py = [], cl = [0], qx = [], qy = [], i, u, m, T, tx, ty, d, o, J = 0, r;
      for (i = 0; i <= N; i++) {
        u = i / N; m = 1 - u;
        px.push(m * m * m * p0[0] + 3 * m * m * u * p1[0] + 3 * m * u * u * p2[0] + u * u * u * p3[0]);
        py.push(m * m * m * p0[1] + 3 * m * m * u * p1[1] + 3 * m * u * u * p2[1] + u * u * u * p3[1]);
        if (i) cl.push(cl[i - 1] + len(px[i] - px[i - 1], py[i] - py[i - 1]));
      }
      T = cl[N];
      for (i = 0; i <= N; i++) {
        tx = px[Math.min(N, i + 1)] - px[Math.max(0, i - 1)]; ty = py[Math.min(N, i + 1)] - py[Math.max(0, i - 1)]; d = len(tx, ty) || 1;
        o = A * Math.sin(2 * PI * cl[i] / T) * Math.sin(PI * cl[i] / T);
        qx.push(px[i] - ty / d * o); qy.push(py[i] + tx / d * o);
        if (i) J += len(qx[i] - qx[i - 1], qy[i] - qy[i - 1]);
      }
      if (run) for (i = 0; i < run.length; i++) { qx.push(run[i][0]); qy.push(run[i][1]); }
      r = sample(qx, qy, a0);
      r.sJ = J;
      return r;
    }
    // a free line (a ray): a gentle swirl and a damped wave, until it is well past the screen edge
    function ray(i, p, Ls) {
      var W = C.W, H = C.H, k = C.k, Um = Math.min(W, H), ds = 3;
      var lam = Um * 0.45, Aw = 24 * rad, ph = 0.9, R = Um * 0.25, Dw = Um * 0.9, SW = 20 * rad, m = w0 + ds;
      var ox = C.x0 + p[0] * k, oy = C.y0 + p[1] * k, a0 = p[2] * rad;
      var Ai = Aw * (0.85 + 0.3 * (((i * 7) % 18) / 17)), li = lam * (0.92 + 0.16 * (((i * 11) % 18) / 17));
      var xs = [ox], ys = [oy], th = [a0], x = ox, y = oy, lastIn = 0, n, s, t;
      for (n = 1; n < 6000; n++) {
        s = n * ds;
        t = a0 + SW * (1 - Math.exp(-s / R)) + Ai * (Math.sin(2 * PI * s / li + ph) - Math.sin(ph)) * Math.exp(-s / Dw);
        x += Math.cos(t) * ds; y += Math.sin(t) * ds;
        xs.push(x); ys.push(y); th.push(t);
        if (x > -m && x < W + m && y > -m && y < H + m) lastIn = n;
        else if ((n - lastIn) * ds > Ls + 2 * w0 + 12) break;
      }
      // at the end the tail is past the first point of the path that is off screen for good: the whole line has left
      return { role: 'out', xs: xs, ys: ys, th: th, ds: ds, a0: a0, Ls: Ls, S: (lastIn + 1) * ds + w0 + Ls, col: p[3] ? CY : GR, fl: lastIn, dur: C.DUR };
    }
    // a polyline with its running length; trace draws its first share e
    function poly(pts) {
      var cl = [0], i;
      for (i = 1; i < pts.length; i++) cl.push(cl[i - 1] + len(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      return { p: pts, cl: cl, L: cl[cl.length - 1] };
    }
    function trace(q, e) {
      var Lm = q.L * e, p = q.p, i, f;
      ctx.moveTo(p[0][0], p[0][1]);
      for (i = 1; i < p.length; i++) {
        if (q.cl[i] <= Lm) ctx.lineTo(p[i][0], p[i][1]);
        else { f = (Lm - q.cl[i - 1]) / ((q.cl[i] - q.cl[i - 1]) || 1); ctx.lineTo(p[i - 1][0] + (p[i][0] - p[i - 1][0]) * f, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * f); return; }
      }
    }
    // points every step px along a polyline, for the tests
    function dots(q, step, a) {
      var n = Math.max(1, Math.round(q.L / step)), i, j = 1, s, f, p = q.p;
      for (i = 0; i <= n; i++) {
        s = q.L * i / n;
        while (j < p.length - 1 && q.cl[j] < s) j++;
        f = (s - q.cl[j - 1]) / ((q.cl[j] - q.cl[j - 1]) || 1);
        a.push([p[j - 1][0] + (p[j][0] - p[j - 1][0]) * f, p[j - 1][1] + (p[j][1] - p[j - 1][1]) * f]);
      }
      return a;
    }
    var boxOf = function (pts, pad) {
      var b = { l: 1e9, t: 1e9, r: -1e9, b: -1e9 };
      pts.forEach(function (p) { b.l = Math.min(b.l, p[0]); b.t = Math.min(b.t, p[1]); b.r = Math.max(b.r, p[0]); b.b = Math.max(b.b, p[1]); });
      b.l -= pad; b.t -= pad; b.r += pad; b.b += pad;
      return b;
    };
    var hit = function (a, b) { return a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b; };
    // cut a shape out of what is drawn so far (a tree in front of a tower), then draw over the hole
    var knock = function (path) { ctx.save(); ctx.globalCompositeOperation = 'destination-out'; ctx.beginPath(); path(); ctx.fill(); ctx.restore(); };
    var ell = function (x, y, rx, ry) { ctx.moveTo(x + rx, y); ctx.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), 0, 0, 2 * PI); };
    var ellPts = function (x, y, rx, ry, n) { var a = [], i; for (i = 0; i < n; i++) a.push([x + rx * Math.cos(2 * PI * i / n), y + ry * Math.sin(2 * PI * i / n)]); return a; };
    var rgba = function (c, a) { return 'rgba(' + c + ',' + a.toFixed(3) + ')'; };

    // ---------- the city ----------
    // a tower: vertical walls on the ground line, a rhombus roof on top (the logo's 30-degree isometry) and one front
    // edge; its line lands on the apex (or the mast's tip) and the outline pours down both sides at once.
    // Inner edges: [points, the corner of the left side they start from, or -1 and the inner edge they continue]
    function tower(tw) {
      var cx = tw.cx, a = tw.a, Hb = tw.Hb, g = C.yg, FL = [cx - a, g], FR = [cx + a, g], FC = [cx, g], o = { pre: null, ch: [] };
      var TL, TR, T, F;
      if (tw.kind === 'setback') {
        var a2 = 0.6 * a, H2 = tw.H2, TL1 = [cx - a, g - Hb], TR1 = [cx + a, g - Hb], C1 = [cx, g - Hb + a * TN];
        var PL = [cx - a2, g - Hb - (a - a2) * TN], PR = [cx + a2, g - Hb - (a - a2) * TN], PLb = [cx - a2, g - Hb], PRb = [cx + a2, g - Hb], C2b = [cx, g - Hb + a2 * TN];
        TL = [cx - a2, g - Hb - H2]; TR = [cx + a2, g - Hb - H2]; T = [cx, g - Hb - H2 - a2 * TN]; F = [cx, g - Hb - H2 + a2 * TN];
        o.br = [[T, TL, PL, TL1, FL], [T, TR, PR, TR1, FR]];
        // what shows in front: the upper block's roof and front edge, its foot on the lower roof, the lower roof's front
        o.inn = [[[TL, F], 1], [[TR, F], 1], [[F, C2b], -1, 0], [[PL, PLb], 2], [[PR, PRb], 2], [[PLb, C2b], -1, 3], [[PRb, C2b], -1, 4], [[TL1, C1], 3], [[TR1, C1], 3], [[C1, FC], -1, 7]];
        o.out = [FL, TL1, PL, TL, T, TR, PR, TR1, FR];
      } else {
        TL = [cx - a, g - Hb]; TR = [cx + a, g - Hb]; T = [cx, g - Hb - a * TN]; F = [cx, g - Hb + a * TN];
        o.br = [[T, TL, FL], [T, TR, FR]];
        o.inn = [[[TL, F], 1], [[TR, F], 1], [[F, FC], -1, 0]];
        o.out = [FL, TL, T, TR, FR];
      }
      o.land = T;
      if (tw.kind === 'mast') { o.pre = [[cx, T[1] - 0.3 * h * tw.fh], T]; o.land = o.pre[0]; }
      if (tw.kind === 'works') {
        // two chimneys standing on the roof, toward the back
        var cw = Math.max(3, 0.06 * h), chH = 0.3 * h * tw.fh;
        [-0.4, 0.22].forEach(function (f) {
          var x = cx + tw.side * f * a, yb = g - Hb - (a - Math.abs(x - cx)) * TN * 0.35;
          o.ch.push({ x: x, w: cw, y: yb, top: yb - chH });
        });
      }
      return o;
    }
    function build() {
      var W = C.W, H = C.H, k = C.k, w = 79 * k, x0 = C.x0, yg = C.yg, ys = C.ys, Um = Math.min(W, H);
      var Ls = Math.max(100, Math.min(192, Um * 0.21));
      h = 96 * k;
      w0 = Math.max(2.6, Math.min(4.4, 2.4 * k));
      lw = Math.max(1.5, Math.min(2.4, 1.25 * k));
      ease = bez(0.3, 0, 0.5, 0.85);
      easeB = bez(0.3, 0, 0.3, 1);
      var inL = x0 + 2 * k, inR = x0 + 77 * k, mS = Math.max(10, 0.025 * W);
      var avail = Math.min(inL - mS, W - mS - inR, 3.3 * w), n = avail >= 2 * w ? 4 : 3;
      var spec = { '-1': TOWERS['-1'].slice(0, n), '1': n === 4 ? TOWERS['1'] : [TOWERS['1'][0], TOWERS['1'][1], TOWERS['1'][3]] };
      var span = function (T) { var s = 0, i; for (i = 0; i < T.length; i++) s += T[i][0] + GAPS[i]; return s * w; };
      var f = Math.min(1.6, avail / Math.max(span(spec['-1']), span(spec['1'])));
      // heights shrink when the sky is short (a phone held sideways)
      var tallest = 0, mTop = Math.max(14, 0.04 * H);
      [-1, 1].forEach(function (sd) { spec[sd].forEach(function (s, i) {
        var a = s[0] * w * f / 2, extra = s[2] === 'mast' ? 0.3 * h : s[2] === 'setback' ? 0.42 * h : s[2] === 'works' ? 0.32 * h : 0;
        tallest = Math.max(tallest, s[1] * h + extra + a * TN * 2);
      }); });
      var fh = Math.min(1, (yg - mTop) / tallest);
      var towers = { '-1': [], '1': [] };
      [-1, 1].forEach(function (sd) {
        var x = sd < 0 ? inL : inR;
        spec[sd].forEach(function (s, i) {
          x += sd * GAPS[i] * w * f;
          var a = s[0] * w * f / 2;
          towers[sd].push({ side: sd, rank: i, cx: x + sd * a, a: a, Hb: s[1] * h * fh, H2: 0.42 * h * fh, fh: fh, kind: s[2] });
          x += sd * 2 * a;
        });
      });
      // flights: the inner towers are reached first; the outline pours for PO ms
      var FLY = [700, 790, 880, 970], DRAIN = 260;
      P.forEach(function (p, i) {
        var r = ROLE[i], sd, tw, gm, S = [x0 + p[0] * k, C.y0 + p[1] * k], a0 = p[2] * rad, l, d, J, y, ln;
        if (r && r[0] === 't') {
          sd = r[1]; tw = r[2] === 9 ? towers[sd][towers[sd].length - 1] : towers[sd][r[2]];
          if (!tw || (r[2] !== 9 && tw.kind === 'works')) { L.push(ray(i, p, Ls)); return; }
          gm = tower(tw);
          d = len(gm.land[0] - S[0], gm.land[1] - S[1]);
          // it lands from above, moving down and a little outward; the farther the tower, the higher the arc
          l = curve(S, a0, gm.land, [sd * Math.sin(18 * rad), Math.cos(18 * rad)], 0.55 * d, 0.5 * d, 0.06 * d);
          l.role = 'building'; l.a0 = a0; l.col = p[3] ? CY : GR; l.Ls = Math.min(Ls, 0.55 * l.T); l.S = l.T;
          l.dur = FLY[tw.rank]; l.tL = C.T0 + l.dur; l.drain = DRAIN; l.fl = l.xs.length - 1;
          L.push(l);
          B.push(pour(tw, gm, i, l));
          return;
        }
        if (r) {
          // the ground or the street: the line swoops down to its level, then runs out past the edge laying the line
          sd = r[1]; y = r[0] === 'g' ? yg : ys;
          J = [sd < 0 ? inL - (r[0] === 'g' ? 0.55 : 0.95) * w : inR + (r[0] === 'g' ? 0.55 : 0.95) * w, y];
          d = len(J[0] - S[0], J[1] - S[1]);
          l = curve(S, a0, J, [sd, 0], 0.45 * d, 0.45 * d, 0.1 * d, [[sd < 0 ? -(Ls + w0 + 8) : W + Ls + w0 + 8, y]]);
          l.role = r[0] === 'g' ? 'ground' : 'street'; l.a0 = a0; l.col = p[3] ? CY : GR; l.Ls = Ls; l.S = l.T;
          l.dur = r[0] === 'g' ? 1500 : 1650; l.fl = Math.min(l.xs.length - 1, Math.round(l.sJ / l.ds) + 12);
          L.push(l);
          ln = towers[sd][towers[sd].length - 1];
          Tr.push({ l: l, J: J, y: y, sd: sd, tJ: C.T0 + l.dur * inv(ease, l.sJ / l.S), xin: r[0] === 'g' ? (sd < 0 ? inL - 0.05 * w : inR + 0.05 * w) : x0 + w / 2,
            xo: ln.cx + sd * (ln.a + 0.1 * w) });
          return;
        }
        L.push(ray(i, p, Ls));
      });
      details(towers);
      info();
    }
    // a tower's strokes: the outline flows out of the point where the line landed like poured ink, one front moving
    // at one speed along every edge: down the mast, down both sides, and into each inner edge as it passes the corner
    // that edge starts from. s0 is how far the front has come when an edge begins
    var PO = 560, out2 = function (u) { u = 1 - c01(u); return 1 - u * u; };
    function pour(tw, gm, li, l) {
      var S = [], pre = gm.pre ? poly(gm.pre) : null, s0 = pre ? pre.L : 0, br = gm.br.map(poly), ins = [], smax = 0, pts = [], all = [];
      if (pre) S.push({ q: pre, s0: 0, a: 1, w: lw });
      br.forEach(function (q) { S.push({ q: q, s0: s0, a: 1, w: lw }); });
      gm.inn.forEach(function (e) {
        var q = poly(e[0]), s = { q: q, s0: e[1] >= 0 ? s0 + br[0].cl[e[1]] : ins[e[2]].s0 + ins[e[2]].q.L, a: 0.7, w: 0.8 * lw };
        ins.push(s); S.push(s);
      });
      // the chimneys rise from the roof while the walls go down
      gm.ch.forEach(function (c, j) {
        S.push({ q: poly([[c.x - c.w / 2, c.y], [c.x - c.w / 2, c.top], [c.x + c.w / 2, c.top], [c.x + c.w / 2, c.y]]), s0: s0 + br[0].cl[1] * (1 + 0.6 * j), a: 0.85, w: 0.8 * lw, ch: c });
      });
      S.forEach(function (s) { smax = Math.max(smax, s.s0 + s.q.L); });
      S.forEach(function (s) { s.smax = smax; dots(s.q, 6, pts); all = all.concat(s.q.p); });
      // a point hidden behind a chimney is not part of the drawn outline
      pts = pts.filter(function (p) {
        return !gm.ch.some(function (c) { return p[0] > c.x - c.w / 2 + 1.5 && p[0] < c.x + c.w / 2 - 1.5 && p[1] > c.top + 1.5 && p[1] < c.y - 1.5; });
      });
      return { tw: tw, line: li, land: gm.land, at: l.tL, t: Math.ceil(l.tL + PO), S: S, col: l.col, out: gm.out, pts: pts, box: boxOf(all, lw), ch: gm.ch };
    }

    // ---------- what lives in the city ----------
    function details(towers) {
      var W = C.W, H = C.H, k = C.k, w = 79 * k, yg = C.yg, ys = C.ys, x0 = C.x0, ld = 0.9 * lw;
      var built = Math.min.apply(null, B.map(function (b) { return b.t; })), all = Math.max.apply(null, B.map(function (b) { return b.t; }));
      var logo = { l: x0, t: C.y0, r: x0 + w, b: C.y0 + 96 * k }, boxes = B.map(function (b) { return b.box; }), mTop = Math.max(10, 0.03 * H);
      var Lt = towers['-1'], Rt = towers['1'], works = B.filter(function (b) { return b.tw.kind === 'works'; })[0];
      var add = function (d) { d.box = d.box || boxOf(d.pts, ld); D.push(d); return d; };

      // smoke: wisps rise from the chimneys and drift toward the middle of the screen, fading in and out
      var SP = 1000, SL = 2600, rise = 0.62 * h, drift = 0.22 * h, wl = 0.2 * h, t0s = works.t + 80;
      var wisp = function (c, j, n) {
        var b0 = t0s + j * SP / 2 + n * SP;
        return { b0: b0, at: function (t) {
          var u = (t - b0) / SL, s = 0.7 + 0.6 * u, x = c.x - works.tw.side * drift * io2(u), y = c.top - 4 - rise * u, pts = [], i, v;
          for (i = 0; i <= 12; i++) { v = i / 12; pts.push([x + Math.sin(v * 2 * PI + u * 5 + j) * 0.035 * h * s, y - v * wl * s]); }
          return { u: u, a: 0.7 * Math.pow(Math.sin(PI * c01(u)), 0.8), pts: pts };
        } };
      };
      var smokeAt = function (t, fn) {
        works.ch.forEach(function (c, j) {
          var n0 = Math.max(0, Math.floor((t - t0s - j * SP / 2 - SL) / SP)), n;
          for (n = n0; n <= n0 + 3; n++) { var wsp = wisp(c, j, n), s = wsp.at(t); if (s.u > 0 && s.u < 1) fn(s); }
        });
      };
      var smoke = add({ kind: 'smoke', t0: t0s, t1: t0s + 500, pts: [], box: null, draw: function (t) {
        if (t < t0s) return;
        ctx.lineWidth = ld;
        smokeAt(t, function (s) { ctx.strokeStyle = rgba(SMOKE, s.a); ctx.beginPath(); trace(poly(s.pts), 1); ctx.stroke(); });
      } });
      smokeAt(C.SCENE, function (s) { if (s.a >= 0.45) s.pts.forEach(function (p) { smoke.pts.push(p); }); });
      // its room: every place a wisp can be
      smoke.box = (function () {
        var a = [];
        works.ch.forEach(function (c) { a.push([c.x + 0.06 * h, c.top]); a.push([c.x - works.tw.side * drift - 0.06 * h, c.top - 4 - rise - wl * 1.3]); });
        return boxOf(a, ld);
      })();

      // trees in front of the towers, cut out of the lines behind them
      var T = [], tp = function (x, kind, s) { if (x > 0.08 * h + 4 && x < W - 0.08 * h - 4) T.push([x, kind, s]); };
      tp((Lt[0].cx - Lt[0].a + Lt[1].cx + Lt[1].a) / 2, 'round', 1);
      tp(Lt[Lt.length - 1].cx - 0.45 * Lt[Lt.length - 1].a, 'poplar', 1);
      tp((Rt[0].cx + Rt[0].a + Rt[1].cx - Rt[1].a) / 2, 'poplar', 0.9);
      tp(Rt[Rt.length - 1].cx + 0.35 * Rt[Rt.length - 1].a, 'round', 0.9);
      tp(Rt[Rt.length - 1].cx + Rt[Rt.length - 1].a + 0.1 * h, 'poplar', 0.8);
      T.sort(function (a, b) { return Math.abs(a[0] - x0 - w / 2) - Math.abs(b[0] - x0 - w / 2); });
      T.forEach(function (tr, i) {
        var x = tr[0], s = tr[2], round = tr[1] === 'round', t0 = all + 70 * i;
        var tH = (round ? 0.13 : 0.08) * h * s, rx = (round ? 0.08 : 0.052) * h * s, ry = (round ? 0.08 : 0.15) * h * s, cy = yg - tH - ry * 0.8;
        var pts = [];
        dots(poly([[x, yg], [x, cy + ry + 1]]), 4, pts);
        ellPts(x, cy, rx, ry, 16).forEach(function (p) { pts.push(p); });
        add({ kind: 'tree', t0: t0, t1: t0 + 480, pts: pts, draw: function (t) {
          var u = c01((t - t0) / 170), v = c01((t - t0 - 110) / 370), g;
          if (u <= 0) return;
          ctx.strokeStyle = rgba(TREE, 1); ctx.lineWidth = ld;
          ctx.beginPath(); ctx.moveTo(x, yg); ctx.lineTo(x, yg - (yg - cy) * out3(u)); ctx.stroke();
          if (v <= 0) return;
          g = back(v);
          knock(function () { ell(x, cy, rx * g + ld, ry * g + ld); });
          ctx.beginPath(); ell(x, cy, rx * g, ry * g); ctx.stroke();
        } });
      });

      // stops along the street once it is laid from edge to edge, and a bus that pulls in at the first
      var tS = built;
      Tr.forEach(function (r) {
        tS = Math.max(tS, r.tJ + 380);
        if (r.l.role === 'street') tS = Math.max(tS, C.T0 + r.l.dur * inv(ease, (r.l.sJ + Math.abs(r.J[0] - (r.sd < 0 ? 4 : W - 4))) / r.l.S));
      });
      var sr = Math.max(3, 0.036 * h), SX = [x0 + w / 2 - 1.2 * w, x0 + w / 2, x0 + w / 2 + 1.4 * w].filter(function (x) { return x > sr + 6 && x < W - sr - 6; });
      SX.forEach(function (x, i) {
        var t0 = tS + 60 + 110 * i;
        add({ kind: 'stop', t0: t0, t1: t0 + 280, pts: ellPts(x, ys, sr, sr, 12), draw: function (t) {
          var u = c01((t - t0) / 280), g;
          if (u <= 0) return;
          g = back(u);
          knock(function () { ell(x, ys, (sr + lw / 2) * g, (sr + lw / 2) * g); });
          ctx.strokeStyle = rgba(BUS, 1); ctx.lineWidth = ld;
          ctx.beginPath(); ell(x, ys, sr * g, sr * g); ctx.stroke();
        } });
      });
      // the bus drives in from the left edge on the street line and pulls up just before the first stop
      var bh = 0.56 * (ys - yg), bw = 2.6 * bh, wr = 0.2 * bh, bx1 = SX[0] - sr - 0.35 * bh - bw, bx0 = -bw - 12, tb0 = Math.min(tS + 160, C.SCENE - 760), tb1 = tb0 + 700;
      var busAt = function (t) { return bx0 + (bx1 - bx0) * out3((t - tb0) / (tb1 - tb0)); };
      var busShape = function (bx) {
        var top = ys - 2 * wr - bh, body = [[bx + 0.22 * bh, top], [bx + bw - 0.3 * bh, top], [bx + bw, top + 0.35 * bh], [bx + bw, ys - 2 * wr], [bx, ys - 2 * wr], [bx, top + 0.22 * bh], [bx + 0.22 * bh, top]];
        return { body: body, win: [[bx + 0.18 * bw, top + 0.38 * bh], [bx + 0.82 * bw, top + 0.38 * bh]], wh: [[bx + 0.25 * bw, ys - wr], [bx + 0.75 * bw, ys - wr]] };
      };
      var bus = add({ kind: 'bus', t0: tb0, t1: tb1, pts: [], draw: function (t) {
        if (t < tb0) return;
        var s = busShape(busAt(t));
        ctx.strokeStyle = rgba(BUS, 1); ctx.lineWidth = ld;
        ctx.beginPath(); trace(poly(s.body), 1); ctx.moveTo(s.win[0][0], s.win[0][1]); ctx.lineTo(s.win[1][0], s.win[1][1]);
        s.wh.forEach(function (p) { ell(p[0], p[1], wr, wr); });
        ctx.stroke();
      } });
      (function () {
        var s = busShape(busAt(C.SCENE));
        dots(poly(s.body), 4, bus.pts);
        s.wh.forEach(function (p) { ellPts(p[0], p[1], wr, wr, 8).forEach(function (q) { bus.pts.push(q); }); });
        bus.box = boxOf(bus.pts, ld);
      })();

      // the sky: a sun (heat), two clouds and two gusts of wind (weather), above the lower towers, clear of the rest
      var taken = boxes.concat([logo, smoke.box]);
      var skyline = function (l, r) { var y = yg; taken.forEach(function (b) { if (b.l < r && l < b.r) y = Math.min(y, b.t); }); return y; };
      var place = function (x, bw, bh, lift) {
        var tries = [0, 0.3, -0.3, 0.6, -0.6, 1, -1, 1.5, -1.5], sc = [1, 0.85, 0.7], i, j, cx, cy, b, sw, sh;
        for (j = 0; j < sc.length; j++) for (i = 0; i < tries.length; i++) {
          sw = bw * sc[j]; sh = bh * sc[j];
          cx = Math.max(sw / 2 + 4, Math.min(W - sw / 2 - 4, x + tries[i] * bw));
          cy = Math.max(mTop + sh / 2, skyline(cx - sw / 2 - 4, cx + sw / 2 + 4) - lift - sh / 2);
          b = { l: cx - sw / 2, t: cy - sh / 2, r: cx + sw / 2, b: cy + sh / 2 };
          if (!taken.some(function (o) { return hit(o, b); })) { taken.push(b); return { x: cx, y: cy, s: sc[j], box: b }; }
        }
        return null;
      };
      var mid = function (a, b) { return (a.cx + b.cx) / 2; }, nL = Lt.length;
      // the sun over the outer left towers
      var r0 = 0.095 * h, sp = place(mid(Lt[nL - 1], Lt[nL - 2]), 3.9 * r0, 3.9 * r0, 0.3 * h);
      if (sp) (function () {
        var r = r0 * sp.s, x = sp.x, y = sp.y, t0 = built + 120, pts = ellPts(x, y, r, r, 16);
        var ray = function (i, t) { var a = -PI / 2 + i * PI / 4 + Math.max(0, t - t0) * 2 * PI / 36000; return [Math.cos(a), Math.sin(a)]; };
        for (var i = 0; i < 8; i++) { var d = ray(i, C.SCENE); pts.push([x + d[0] * r * 1.62, y + d[1] * r * 1.62]); }
        add({ kind: 'sun', t0: t0, t1: t0 + 760, pts: pts, box: sp.box, draw: function (t) {
          var u = c01((t - t0) / 460), i, v, d;
          if (u <= 0) return;
          ctx.strokeStyle = rgba(SUN, 1); ctx.lineWidth = ld;
          ctx.beginPath(); ctx.arc(x, y, r, -PI / 2, -PI / 2 + 2 * PI * out3(u)); ctx.stroke();
          ctx.beginPath();
          for (i = 0; i < 8; i++) {
            v = out3((t - t0 - 300 - 35 * i) / 220);
            if (v <= 0) continue;
            d = ray(i, t);
            ctx.moveTo(x + d[0] * r * 1.4, y + d[1] * r * 1.4); ctx.lineTo(x + d[0] * r * (1.4 + 0.45 * v), y + d[1] * r * (1.4 + 0.45 * v));
          }
          ctx.stroke();
        } });
      })();
      // clouds: a flat base and three bumps; they float a little from side to side
      // the outline of a cloud cw wide, around the middle of its base at (0, 0): up and over three bumps from the base's
      // left end to its right end, then the base back
      var cloudShape = function (cw) {
        var cs = [[-0.27, -0.12, 0.21], [0, -0.25, 0.27], [0.27, -0.1, 0.19]].map(function (c) { return [c[0] * cw, c[1] * cw, c[2] * cw]; });
        var meet = function (a, b) {
          var dx2 = b[0] - a[0], dy = b[1] - a[1], d = len(dx2, dy), m = (a[2] * a[2] - b[2] * b[2] + d * d) / (2 * d), hh = Math.sqrt(Math.max(0, a[2] * a[2] - m * m));
          var mx = a[0] + dx2 * m / d, my = a[1] + dy * m / d, p1 = [mx + dy * hh / d, my - dx2 * hh / d], p2 = [mx - dy * hh / d, my + dx2 * hh / d];
          return p1[1] < p2[1] ? p1 : p2;
        };
        var ang = function (c, p) { var a = Math.atan2(p[1] - c[1], p[0] - c[0]); return a < 0 ? a + 2 * PI : a; };
        var base = function (c, sg) { return [c[0] + sg * Math.sqrt(Math.max(0, c[2] * c[2] - c[1] * c[1])), 0]; };
        var arcP = function (c, p, q, out) { var a0 = ang(c, p), a1 = ang(c, q), i, n = 14; if (a1 <= a0) a1 += 2 * PI; for (i = 0; i <= n; i++) out.push([c[0] + c[2] * Math.cos(a0 + (a1 - a0) * i / n), c[1] + c[2] * Math.sin(a0 + (a1 - a0) * i / n)]); };
        var bl = base(cs[0], -1), br = base(cs[2], 1), ab = meet(cs[0], cs[1]), bc = meet(cs[1], cs[2]), pts = [];
        arcP(cs[0], bl, ab, pts); arcP(cs[1], ab, bc, pts); arcP(cs[2], bc, br, pts); pts.push(bl);
        return pts;
      };
      var cloud = function (x, cwid, t0, ph) {
        var dx = 0.05 * h, b0 = boxOf(cloudShape(cwid), 0), cp = place(x, b0.r - b0.l + 2 * dx, b0.b - b0.t, 0.28 * h);
        if (!cp) return;
        var pts = cloudShape(cwid * cp.s), bb = boxOf(pts, 0), ox = cp.x - (bb.l + bb.r) / 2, oy = cp.y - (bb.t + bb.b) / 2, dxs = dx * cp.s;
        pts = pts.map(function (p) { return [p[0] + ox, p[1] + oy]; });
        var q = poly(pts), off = function (t) { return dxs * Math.sin(2 * PI * (t - t0) / 12000 + ph); };
        var d = add({ kind: 'cloud', t0: t0, t1: t0 + 620, pts: dots(q, 6, []).map(function (p) { return [p[0] + off(C.SCENE), p[1]]; }), box: cp.box, draw: function (t) {
          var u = c01((t - t0) / 620);
          if (u <= 0) return;
          ctx.save(); ctx.translate(off(t), 0);
          ctx.strokeStyle = rgba(SKY, 0.75); ctx.lineWidth = ld;
          ctx.beginPath(); trace(q, io2(u)); ctx.stroke();
          ctx.restore();
        } });
        return d;
      };
      cloud(mid(Lt[0], Lt[1]) - 0.2 * w, 0.55 * h, all - 60, 0);
      cloud(Rt[1].cx + 0.1 * w, 0.46 * h, all + 90, 2);
      // wind: two gusts, each a wavy line that ends in a curl; they draw in, hold, and blow away, again and again
      var wp = place(Rt[Rt.length - 1].cx - 0.2 * w, 0.82 * h, 0.4 * h, 0.22 * h);
      if (wp) (function () {
        var G = [0, 1].map(function (j) {
          var s = wp.s, gl = 0.5 * h * s * (j ? 0.75 : 1), rc = 0.075 * h * s * (j ? 0.85 : 1), x = wp.box.l + (j ? 0.18 * h * s : 0), y = wp.box.t + (j ? 0.3 : 0.17) * h * s + rc;
          var pts = [], i, v, ph;
          for (i = 0; i <= 24; i++) { v = i / 24; pts.push([x + gl * v, y + 0.02 * h * s * Math.sin(v * 2 * PI) * (1 - v)]); }
          for (i = 1; i <= 30; i++) { ph = PI / 2 - 2 * PI * 0.95 * i / 30; v = rc * (1 - 0.55 * i / 30); pts.push([x + gl + v * Math.cos(ph), y - rc + v * Math.sin(ph)]); }
          return { q: poly(pts), t0: all + 150 + 150 * j };
        }), PER = 3600, pts = [], ps = [];
        G.forEach(function (g) { dots(g.q, 6, pts); ps = ps.concat(g.q.p); });
        add({ kind: 'wind', t0: G[0].t0, t1: G[1].t0 + 650, pts: pts, box: boxOf(ps, ld), draw: function (t) {
          G.forEach(function (g) {
            if (t < g.t0) return;
            var c = (t - g.t0) % PER, a = 0, e = 1, q = g.q, rest, k2;
            if (c < 650) e = io2(c / 650);
            else if (c > 2600 && c < 3100) a = io2((c - 2600) / 500);
            else if (c >= 3100) return;
            ctx.strokeStyle = rgba(SKY, 0.75 * (1 - a)); ctx.lineWidth = ld;
            ctx.beginPath();
            if (a > 0) { rest = []; for (k2 = 0; k2 < q.p.length; k2++) if (q.cl[k2] >= q.L * a) rest.push(q.p[k2]); if (rest.length > 1) trace(poly(rest), 1); }
            else trace(q, e);
            ctx.stroke();
          });
        } });
      })();
    }

    // what the tests check: where each line starts, how much it turns, where it is at the end; the towers and details
    function info() {
      var lines = L.map(function (l) {
        var a = l.th.slice(1, Math.max(2, l.fl)).map(function (v) { return v / rad; }), mn = Math.min.apply(null, a), mx = Math.max.apply(null, a), flips = 0, sg = 0, i, d, e = [];
        for (i = 1; i < a.length; i++) { d = Math.round((a[i] - a[i - 1]) * 100); d = d > 0 ? 1 : d < 0 ? -1 : 0; if (d && sg && d !== sg) flips++; if (d) sg = d; }
        if (l.role === 'building') for (i = 0; i <= 8; i++) e.push([l.xs[l.xs.length - 1], l.ys[l.ys.length - 1]]);
        else for (i = 0; i <= 8; i++) e.push(at(l, l.S - l.Ls * i / 8).slice(0, 2));
        return { first: [l.xs[0], l.ys[0]], turn: mx - mn, flips: flips, end: e, to: l.role };
      });
      post({ info: { T0: C.T0, DUR: C.DUR, easing: 'cubic-bezier(.3,0,.5,.85)', w0: w0, scene: C.SCENE, ground: C.yg, street: C.ys, lines: lines,
        buildings: B.map(function (b) { return { line: b.line, land: b.land, at: b.at, t: b.t, out: b.out, pts: b.pts, box: b.box }; }),
        details: D.map(function (d) { return { kind: d.kind, t0: Math.round(d.t0), t1: Math.round(d.t1), pts: d.pts, box: d.box }; }) } });
    }

    // ---------- drawing ----------
    // opacity of a free line: whole until halfway, then fading to nothing as it leaves
    var fade = function (p) { return p < 0.5 ? 1 : 1 - Math.pow((p - 0.5) / 0.5, 2.2); };
    // a moving line: a ribbon from the head back along the path, tapering to a point, its colour fading to the tail
    function snake(l, t) {
      var p = (t - C.T0) / l.dur, sh, vis, al = 1, ws = 1, n = 20, i, s, q, u, hw, nx, ny, lx = [], ly = [], rx = [], ry = [];
      if (p < 0) return null;
      if (l.role === 'building') {
        if (t >= l.tL) {
          // landed: the tail drains into the roof while the head shrinks to the outline's width
          u = io2((t - l.tL) / l.drain);
          if (u >= 1) return null;
          sh = l.S; vis = Math.min(l.S, l.Ls) * (1 - u); ws = 1 - (1 - lw / w0) * u;
        } else { sh = l.S * easeB(p); vis = Math.min(sh, l.Ls); }
      } else {
        if (p > 1) return null;
        sh = l.S * ease(p); vis = Math.min(sh, l.Ls); al = fade(p);
      }
      for (i = 0; i <= n; i++) {
        s = sh - vis * i / n; u = (sh - s) / l.Ls; q = at(l, s);
        hw = w0 / 2 * ws * (1 - u * u); nx = -Math.sin(q[2]); ny = Math.cos(q[2]);
        lx.push(q[0] + nx * hw); ly.push(q[1] + ny * hw); rx.push(q[0] - nx * hw); ry.push(q[1] - ny * hw);
      }
      var hd = at(l, sh), tl = at(l, sh - l.Ls), g = ctx.createLinearGradient(hd[0], hd[1], tl[0], tl[1]);
      g.addColorStop(0, rgba(l.col, 1)); g.addColorStop(0.4, rgba(l.col, 0.8)); g.addColorStop(1, rgba(l.col, 0));
      ctx.globalAlpha = al;
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(rx[0], ry[0]);
      ctx.arc(hd[0], hd[1], w0 / 2 * ws, hd[2] - PI / 2, hd[2] + PI / 2);
      for (i = 1; i <= n; i++) ctx.lineTo(lx[i], ly[i]);
      for (i = n; i >= 1; i--) ctx.lineTo(rx[i], ry[i]);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
      return [hd[0], hd[1]];
    }
    // the ground and the street: from where the line touched down, out to the screen edge behind it (fading toward
    // the edge) and in toward the logo
    function lay(r, t) {
      var l = r.l, sh = l.S * ease(c01((t - C.T0) / l.dur)), hx, u, g, e = r.sd < 0 ? 0 : C.W;
      if (sh <= l.sJ) return;
      hx = at(l, sh)[0];
      hx = r.sd < 0 ? Math.max(hx, -4) : Math.min(hx, C.W + 4);
      g = ctx.createLinearGradient(r.xo, 0, e, 0);
      g.addColorStop(0, rgba(l.col, 1)); g.addColorStop(1, rgba(l.col, 0.12));
      ctx.lineWidth = lw; ctx.strokeStyle = g;
      ctx.beginPath(); ctx.moveTo(r.J[0], r.y); ctx.lineTo(hx, r.y); ctx.stroke();
      u = out3((t - r.tJ) / 380);
      if (u > 0) { ctx.strokeStyle = rgba(l.col, 1); ctx.beginPath(); ctx.moveTo(r.J[0], r.y); ctx.lineTo(r.J[0] + (r.xin - r.J[0]) * u, r.y); ctx.stroke(); }
    }
    // one edge of a tower at t ms, landed at tL: how far the pour's front has come along it
    function stroke(s, col, t, tL) {
      var e = c01((s.smax * out2((t - tL) / PO) - s.s0) / s.q.L), c = s.ch;
      if (e <= 0) return;
      // a chimney stands in front of the roof behind it
      if (c) knock(function () { ctx.rect(c.x - c.w / 2 + 0.5, c.y - (c.y - c.top) * e, c.w - 1, (c.y - c.top) * e - 0.5); });
      ctx.strokeStyle = rgba(col, s.a); ctx.lineWidth = s.w;
      ctx.beginPath(); trace(s.q, e); ctx.stroke();
    }
    // one frame at t ms after the intro began; returns where the heads of the moving lines are
    function draw(t) {
      var heads = [];
      ctx.setTransform(C.dpr, 0, 0, C.dpr, 0, 0);
      ctx.clearRect(0, 0, C.W, C.H);
      if (t < C.T0) return heads;
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      Tr.forEach(function (r) { lay(r, t); });
      B.forEach(function (b) { if (t >= b.at) b.S.forEach(function (s) { stroke(s, b.col, t, b.at); }); });
      D.forEach(function (d) { d.draw(t); });
      L.forEach(function (l) { var hd = snake(l, t); if (hd) heads.push(hd); });
      return heads;
    }
    function frame() {
      if (stop) return;
      var t = now() - C.t0;
      draw(t);
      frames.push(Math.round(t));
      if (frames.length > 400) frames.shift();
      // the scene keeps living (clouds, smoke, wind) until the app takes over; a minute is the most it waits
      if (t < 60000) raf(frame); else post({ done: 1 });
    }
    return function (m) {
      if (m.canvas) { C = m; ctx = m.canvas.getContext('2d'); build(); raf(frame); }
      else if (m.seek != null) { stop = 1; post({ seeked: { t: m.seek, heads: draw(m.seek) } }); }
      else if (m.frames) post({ frames: frames.slice() });
      else if (m.stop) stop = 1;
    };
  }
})();
