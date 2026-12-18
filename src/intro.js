/* intro: the logo's two halves lock together, then 18 lines leave its outer corners at the same moment and wind
   away past every screen edge. The halves move by transform and opacity on the compositor; the lines are drawn on
   a canvas by a worker. Neither needs the page's main thread, which is busy compiling the app and decoding the city
   at that moment, so the motion stays smooth. Without a worker that can draw, the same renderer runs on the page.
   This script runs before the app, inline in the page; it keeps to ES5. */
(function () {
  var I = document.getElementById('intro');
  if (!I) return;
  if (window.__UT_NOINTRO) { I.parentNode.removeChild(I); return; }
  var T0 = 420, DUR = 1880;
  // st: shared with the app (ui.js) and the tests; end is when the last line has left the screen
  var st = window.__utIntro = { t0: performance.now(), skip: 0, end: T0 + DUR, alive: false };
  var W = innerWidth, H = innerHeight, h = Math.max(96, Math.min(168, Math.min(W, H) * 0.2)), k = h / 96, w = 79 * k;
  var x0 = Math.round((W - w) / 2), y0 = Math.round(H * 0.45 - h / 2), lg = I.querySelector('.ilogo');
  lg.style.left = x0 + 'px'; lg.style.top = y0 + 'px'; lg.style.width = w + 'px'; lg.style.height = h + 'px';
  I.querySelector('.itx').style.top = (y0 + h + 32) + 'px';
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
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !I.animate) return;

  // the halves slide in along the isometric axis, cyan U from below left, green T from above right, and lock;
  // they run on the intro's own clock, like the lines, even when the first frame comes late
  var c = 0.8660254, dj = 0.3 * h;
  [].forEach.call(lg.children, function (sv) {
    var sg = sv.getAttribute('class') === 'lt' ? 1 : -1;
    var a = sv.animate([{ transform: 'translate(' + (sg * c * dj).toFixed(1) + 'px,' + (-sg * 0.5 * dj).toFixed(1) + 'px)', opacity: 0 }, { opacity: 1, offset: 0.5 }, { transform: 'translate(0px,0px)', opacity: 1 }],
      { duration: 520, easing: 'cubic-bezier(.2,.9,.25,1)', fill: 'both' });
    try { a.startTime = st.t0; } catch (e) { /* the browser starts it with the first frame */ }
  });

  // the lines
  var dpr = Math.min(2, window.devicePixelRatio || 1), cv = document.createElement('canvas');
  cv.className = 'ilines';
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  I.insertBefore(cv, I.querySelector('.itx'));
  var cfg = { W: W, H: H, dpr: dpr, k: k, x0: x0, y0: y0, T0: T0, DUR: DUR, t0: (performance.timeOrigin || 0) + st.t0 };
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

  // the line renderer: geometry and drawing in one self-contained function, so a worker can run its source text
  function utLines(post) {
    var C, ctx, L = [], ease, w0, stop = 0, frames = [], ds = 3;
    var raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : function (f) { return setTimeout(f, 16); };
    var now = function () { return (performance.timeOrigin || 0) + performance.now(); };
    // the progress curve cubic-bezier(x1, y1, x2, y2): speeds up out of the logo, travels, slows as it leaves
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
    // where the lines start: the 8 outer corners of the logo (in its 79 x 96 drawing). Each corner sends 2-3 lines
    // outward, inside the angle its two edges leave open, so no two paths cross; the U sends cyan lines, the T green
    var P = [[18.5, 16.5, -90, 1], [18.5, 16.5, -112, 1], [5, 24.3, -128, 1], [5, 24.3, -150, 1], [5, 24.3, -172, 1], [5, 78.1, 165, 1], [5, 78.1, 140, 1], [26.5, 90.5, 112, 1], [26.5, 90.5, 90, 1],
      [52, 90.5, 90, 0], [52, 90.5, 68, 0], [74, 77.8, 52, 0], [74, 77.8, 30, 0], [74, 77.8, 8, 0], [74, 13.6, -15, 0], [74, 13.6, -40, 0], [60, 5.5, -68, 0], [60, 5.5, -90, 0]];
    // point and heading at arc length s; before the start, back along the first heading
    var at = function (l, s) {
      var e = l.xs.length - 1, f, q, r, a;
      if (s <= 0) return [l.xs[0] + Math.cos(l.a0) * s, l.ys[0] + Math.sin(l.a0) * s, l.a0];
      f = s / ds; q = Math.floor(f);
      if (q >= e) { r = s - e * ds; a = l.th[e]; return [l.xs[e] + Math.cos(a) * r, l.ys[e] + Math.sin(a) * r, a]; }
      f -= q;
      return [l.xs[q] + (l.xs[q + 1] - l.xs[q]) * f, l.ys[q] + (l.ys[q + 1] - l.ys[q]) * f, l.th[q + 1]];
    };
    function build() {
      var W = C.W, H = C.H, k = C.k, rad = Math.PI / 180, Um = Math.min(W, H);
      var Ls = Math.max(100, Math.min(192, Um * 0.21));
      w0 = Math.max(2.6, Math.min(4.4, 2.4 * k));
      // the swing: every line turns the same way by the same angle at the same distance (a gentle swirl and a damped
      // wave), so the fan keeps its order and the paths never cross; amplitude and wavelength vary a little per line
      var lam = Um * 0.45, Aw = 24 * rad, ph = 0.9, R = Um * 0.25, Dw = Um * 0.9, SW = 20 * rad, m = w0 + ds;
      ease = bez(0.3, 0, 0.5, 0.85);
      P.forEach(function (p, i) {
        var ox = C.x0 + p[0] * k, oy = C.y0 + p[1] * k, a0 = p[2] * rad;
        var Ai = Aw * (0.85 + 0.3 * (((i * 7) % 18) / 17)), li = lam * (0.92 + 0.16 * (((i * 11) % 18) / 17));
        var xs = [ox], ys = [oy], th = [a0], x = ox, y = oy, lastIn = 0, n, s, t;
        for (n = 1; n < 6000; n++) {
          s = n * ds;
          t = a0 + SW * (1 - Math.exp(-s / R)) + Ai * (Math.sin(2 * Math.PI * s / li + ph) - Math.sin(ph)) * Math.exp(-s / Dw);
          x += Math.cos(t) * ds; y += Math.sin(t) * ds;
          xs.push(x); ys.push(y); th.push(t);
          if (x > -m && x < W + m && y > -m && y < H + m) lastIn = n;
          else if ((n - lastIn) * ds > Ls + 2 * w0 + 12) break;
        }
        // at the end the tail is past the first point of the path that is off screen for good: the whole line has left
        L.push({ xs: xs, ys: ys, th: th, a0: a0, Ls: Ls, S: (lastIn + 1) * ds + w0 + Ls, col: p[3] ? '4,205,245' : '5,222,120', out: lastIn * ds });
      });
      // what the tests check: where each line starts, how much it turns, where it is at the end
      post({ info: { T0: C.T0, DUR: C.DUR, easing: 'cubic-bezier(.3,0,.5,.85)', w0: w0, lines: L.map(function (l) {
        var a = l.th.slice(1, Math.round(l.out / ds)).map(function (v) { return v / rad; }), mn = Math.min.apply(null, a), mx = Math.max.apply(null, a), flips = 0, sg = 0, i, d, e = [];
        for (i = 1; i < a.length; i++) { d = Math.round((a[i] - a[i - 1]) * 100); d = d > 0 ? 1 : d < 0 ? -1 : 0; if (d && sg && d !== sg) flips++; if (d) sg = d; }
        for (i = 0; i <= 8; i++) e.push(at(l, l.S - l.Ls * i / 8).slice(0, 2));
        return { first: [l.xs[0], l.ys[0]], turn: mx - mn, flips: flips, end: e };
      }) } });
    }
    // opacity of every line: whole until halfway, then fading to nothing as it leaves
    var fade = function (p) { return p < 0.5 ? 1 : 1 - Math.pow((p - 0.5) / 0.5, 2.2); };
    // one frame at t ms after the intro began; returns where the heads are
    function draw(t) {
      var p = Math.max(0, Math.min(1, (t - C.T0) / C.DUR)), e = ease(p), heads = [];
      ctx.setTransform(C.dpr, 0, 0, C.dpr, 0, 0);
      ctx.clearRect(0, 0, C.W, C.H);
      if (t < C.T0) return heads;
      ctx.globalAlpha = fade(p);
      L.forEach(function (l) {
        // a ribbon from the head back along the path, tapering to a point, its colour fading towards the tail
        var sh = l.S * e, vis = Math.min(sh, l.Ls), n = 20, i, s, q, u, hw, nx, ny, lx = [], ly = [], rx = [], ry = [];
        for (i = 0; i <= n; i++) {
          s = sh - vis * i / n; u = (sh - s) / l.Ls; q = at(l, s);
          hw = w0 / 2 * (1 - u * u); nx = -Math.sin(q[2]); ny = Math.cos(q[2]);
          lx.push(q[0] + nx * hw); ly.push(q[1] + ny * hw); rx.push(q[0] - nx * hw); ry.push(q[1] - ny * hw);
        }
        var hd = at(l, sh), tl = at(l, sh - l.Ls), g = ctx.createLinearGradient(hd[0], hd[1], tl[0], tl[1]);
        g.addColorStop(0, 'rgba(' + l.col + ',1)'); g.addColorStop(0.4, 'rgba(' + l.col + ',.8)'); g.addColorStop(1, 'rgba(' + l.col + ',0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(rx[0], ry[0]);
        ctx.arc(hd[0], hd[1], w0 / 2, hd[2] - Math.PI / 2, hd[2] + Math.PI / 2);
        for (i = 1; i <= n; i++) ctx.lineTo(lx[i], ly[i]);
        for (i = n; i >= 1; i--) ctx.lineTo(rx[i], ry[i]);
        ctx.closePath();
        ctx.fill();
        heads.push([hd[0], hd[1]]);
      });
      return heads;
    }
    function frame() {
      if (stop) return;
      var t = now() - C.t0;
      draw(t);
      if (frames.length < 400) frames.push(Math.round(t));
      if (t < C.T0 + C.DUR + 100) raf(frame); else post({ done: 1 });
    }
    return function (m) {
      if (m.canvas) { C = m; ctx = m.canvas.getContext('2d'); build(); raf(frame); }
      else if (m.seek != null) { stop = 1; post({ seeked: { t: m.seek, heads: draw(m.seek) } }); }
      else if (m.frames) post({ frames: frames.slice() });
      else if (m.stop) stop = 1;
    };
  }
})();
