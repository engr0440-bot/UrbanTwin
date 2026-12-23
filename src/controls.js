// ============ map controls: one finger pans, two fingers zoom, turn or tilt; wheel zooms to the cursor ============
// The camera state lives in camState()/setCam() (engine.js); this class only turns input into state changes.
// Time comes from clock(), so smoothing, inertia and tap timing are deterministic in the test harness.
class MapCtl {
  constructor(cam, el) {
    this.cam = cam; this.el = el;
    this.target = new THREE.Vector3();
    this.minDistance = GEST.D_MIN; this.maxDistance = GEST.D_MAX;
    this.autoRotate = false; this.autoRotateSpeed = 0.6; this.enabled = true;
    this.onTap = null;
    this.ls = { start: [], change: [] };
    this.ptrs = new Map();
    this.mode = null; this.g0 = null; this.prev = null;
    this.zoom = null; this.vel = null; this.pend = null; this.lastTap = null; this.zAnim = null;
    this.lastT = clock(); this.moved = false;
    el.style.touchAction = 'none';
    el.addEventListener('pointerdown', e => this.down(e));
    el.addEventListener('pointermove', e => this.move(e));
    el.addEventListener('pointerup', e => this.up(e));
    el.addEventListener('pointercancel', e => this.up(e, true));
    el.addEventListener('lostpointercapture', e => this.up(e, true));   // after a normal lift there is nothing left to do
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.release(); });
    el.addEventListener('wheel', e => this.wheel(e), { passive: false });
    el.addEventListener('contextmenu', e => e.preventDefault());
    document.addEventListener('gesturestart', e => e.preventDefault());
    window.addEventListener('keydown', e => this.key(e));
  }
  addEventListener(type, fn) { this.ls[type].push(fn); }
  emit(type) { this.ls[type].forEach(f => f()); }

  // ---- state helpers ----
  // ground point under a screen point: the plane through the target (steady for dragging) or the terrain
  planeAt(cx, cy, y = this.target.y) {
    this.cam.updateMatrixWorld();
    const r = this.el.getBoundingClientRect();
    const v = new THREE.Vector3(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1, 0.5).unproject(this.cam);
    const o = this.cam.position, dir = v.sub(o).normalize();
    if (dir.y > -1e-4) return null;
    const t = (y - o.y) / dir.y;
    return t > 0 ? [o.x + dir.x * t, o.z + dir.z * t] : null;
  }
  groundPt(cx, cy) { return groundAt(cx, cy) || this.planeAt(cx, cy); }
  // Past a zoom limit the map gives a little and springs back when the fingers leave: a dead stop looks like a frozen
  // map. give() turns the distance the fingers ask for into the one shown; taken() is its inverse.
  give(d) { const lim = clamp(d, this.minDistance, this.maxDistance); return lim * clamp(Math.pow(d / lim, GEST.GIVE), 0.65, 1.4); }
  taken(d) { const lim = clamp(d, this.minDistance, this.maxDistance); return lim * Math.pow(d / lim, 1 / GEST.GIVE); }
  spring() {
    if (this.zAnim) return;
    const d0 = camState().d, d1 = clamp(d0, this.minDistance, this.maxDistance);
    if (Math.abs(d1 / d0 - 1) < 1e-4) { this.loose = false; return; }
    const P = this.mid && this.planeAt(this.mid[0], this.mid[1]);
    this.zAnim = anim(reduceMotion() ? 1 : 260, t => { const s = camState(); this.apply(this.zoomAbout(P, (d0 * Math.pow(d1 / d0, easeOut(t))) / s.d, s)); }, () => { this.zAnim = null; this.loose = false; });
  }
  // apply limits, keep the camera above the terrain, write the camera
  apply(s) {
    if (!this.loose) s.d = clamp(s.d, this.minDistance, this.maxDistance);
    s.p = clamp(s.p, 0, tiltLimit(s.d));
    for (let k = 0; k < 80; k++) {
      const cx = s.x + s.d * Math.sin(s.p) * Math.sin(s.a), cz = s.z + s.d * Math.sin(s.p) * Math.cos(s.a);
      if (hT(s.x, s.z) + s.d * Math.cos(s.p) >= hT(cx, cz) + GEST.CAM_MIN) break;
      if (s.p > 0.02) s.p = Math.max(0, s.p - 0.03); else s.d *= 1.05;
    }
    setCam(s);
    this.moved = true;
    this.emit('change');
  }
  zoomAbout(P, k, s = camState()) {
    const d = this.loose ? s.d * k : clamp(s.d * k, this.minDistance, this.maxDistance), kk = d / s.d;
    if (P) { s.x = P[0] + (s.x - P[0]) * kk; s.z = P[1] + (s.z - P[1]) * kk; }
    s.d = d;
    return s;
  }
  // turn the view by `rot` (screen angle, clockwise positive) about ground point P
  turnAbout(P, rot, s = camState()) {
    s.a += rot;
    if (P) { const vx = P[0] - s.x, vz = P[1] - s.z, c = Math.cos(-rot), n = Math.sin(-rot); s.x = P[0] - (vx * c - vz * n); s.z = P[1] - (vx * n + vz * c); }
    return s;
  }
  // move the view by screen pixels, as a drag of the ground would
  panBy(dx, dy) {
    const cx = this.el.clientWidth / 2, cy = this.el.clientHeight / 2, a = this.planeAt(cx, cy), b = this.planeAt(cx + dx, cy + dy);
    if (!a || !b) return;
    const s = camState(); s.x += a[0] - b[0]; s.z += a[1] - b[1];
    this.apply(s);
  }
  zoomAt(cx, cy, k, ms = 280) {
    this.stopAnims();
    this.loose = false;
    const P = this.groundPt(cx, cy);
    let done = 1;
    this.zAnim = anim(reduceMotion() ? 1 : ms, t => { const kk = Math.pow(k, easeOut(t)); this.apply(this.zoomAbout(P, kk / done)); done = kk; }, () => { this.zAnim = null; });
  }
  stopAnims() {
    if (this.zAnim) { E.anims = E.anims.filter(a => a !== this.zAnim); this.zAnim = null; }
    this.zoom = null; this.vel = null; this.glide = null; this.flick = null;
  }

  // ---- pointers ----
  down(e) {
    if (!this.enabled) return;
    if (e.pointerType !== 'touch' && e.button !== 0 && e.button !== 2) return;
    // The first finger on an empty glass. Any finger still on the list has left without the page being told (a system
    // gesture, a call): kept, it would turn every later pinch into a three-finger gesture and the map would stand still.
    if (e.isPrimary) this.release();
    try { this.el.setPointerCapture(e.pointerId); } catch (_) { /* not capturable */ }
    this.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t0: clock(), b: e.button, mod: e.ctrlKey || e.metaKey || e.shiftKey, multi: false });
    this.stopAnims();
    this.emit('start');
    if (this.ptrs.size < 3) this.begin();   // a third finger or a palm changes nothing: the first two go on
  }
  // a finger, a button or the glide after them is moving the map
  busy() { return this.ptrs.size > 0 || !!this.zoom || !!this.vel || !!this.zAnim || !!this.glide; }
  release() { this.ptrs.clear(); this.mode = null; this.twoTapAt = null; }
  begin() {
    const P = [...this.ptrs.values()];
    this.track = [];
    if (P.length === 1) {
      const p = P[0], L = this.lastTap;
      this.mode = p.b === 2 || p.mod ? 'orbit' : 'pan';
      this.grab = this.planeAt(p.x, p.y);
      // the second tap of a double tap, held: slide it down to zoom in, up to zoom out, with one hand
      if (this.mode === 'pan' && !p.multi && L && p.t0 - L.t < GEST.DBL_MS && Math.hypot(p.x - L.x, p.y - L.y) < GEST.DBL_PX) {
        this.mode = 'slide'; this.pend = null; this.slid = false;
        this.raw = null; this.mid = [p.x, p.y]; this.slideP = this.groundPt(p.x, p.y);
      }
    } else {
      for (const q of P) q.multi = true;   // a finger of a two-finger gesture never ends as a tap
      this.mode = 'two';
      this.g0 = [[P[0].x, P[0].y], [P[1].x, P[1].y]];
      this.prev = this.g0;
      this.twist = 0; this.turning = false;
      this.raw = null; this.rate = [];
      this.twoTap = Math.max(...P.map(q => clock() - q.t0)) < 250;
    }
  }
  move(e) {
    const q = this.ptrs.get(e.pointerId);
    if (!q) return;
    q.x = e.clientX; q.y = e.clientY;
    // fingers win over a flight the app has started under them (a city that has just loaded, the idle tour)
    if (E.fly) { cancelFly(); this.begin(); return; }
    const P = [...this.ptrs.values()];
    if (this.mode === 'pan' && P.length === 1) {
      const now = this.planeAt(q.x, q.y);
      if (this.grab && now) {
        const s = camState(), dx = this.grab[0] - now[0], dz = this.grab[1] - now[1];
        s.x += dx; s.z += dz;
        this.apply(s);
        this.track.push({ t: clock(), dx, dz });
        if (this.track.length > 6) this.track.shift();
      }
    } else if (this.mode === 'slide' && P.length === 1) {
      if (!this.slid && Math.abs(q.y - q.y0) < 6) return;
      const s = camState(), from = this.slid ? this.slideY : q.y0;
      this.slid = true; this.slideY = q.y; this.lastTap = null;
      this.loose = true;
      this.raw = (this.raw == null ? this.taken(s.d) : this.raw) * Math.exp(-(q.y - from) * 0.009);
      this.apply(this.zoomAbout(this.slideP, this.give(this.raw) / s.d, s));
    } else if (this.mode === 'orbit' && P.length === 1) {
      const s = camState(), dx = e.movementX || 0, dy = e.movementY || 0;
      s.a -= (dx / Math.max(1, this.el.clientHeight)) * Math.PI;
      s.p += (dy / Math.max(1, this.el.clientHeight)) * Math.PI * 0.6;
      this.apply(s);
    } else if (P.length >= 2 && (this.mode === 'two' || this.mode === 'pinch' || this.mode === 'tilt')) {
      const now = [[P[0].x, P[0].y], [P[1].x, P[1].y]];
      if (this.mode === 'two') {
        const c = classifyTwo(this.g0, now);
        if (!c) return;
        this.mode = c;
        this.twoTap = false;
        this.prev = this.g0;
      }
      if (this.mode === 'tilt') {
        const dy = (now[0][1] + now[1][1] - this.prev[0][1] - this.prev[1][1]) / 2, s = camState();
        s.p -= (dy / Math.max(1, this.el.clientHeight)) * Math.PI * 0.75;
        this.apply(s);
      } else {
        const g = pinchDelta(this.prev, now), from = this.planeAt((this.prev[0][0] + this.prev[1][0]) / 2, (this.prev[0][1] + this.prev[1][1]) / 2), to = this.planeAt(g.cx, g.cy);
        let s = camState();
        if (from && to) { s.x += from[0] - to[0]; s.z += from[1] - to[1]; }
        this.loose = true;
        this.mid = [g.cx, g.cy];
        this.raw = (this.raw == null ? this.taken(s.d) : this.raw) * g.scale;
        const k = this.give(this.raw) / s.d;
        s = this.zoomAbout(from, k, s);
        this.rate.push({ t: clock(), k: Math.log(k) });
        if (this.rate.length > 6) this.rate.shift();
        // fingers wobble a few degrees in any pinch: the map turns only after a deliberate twist
        this.twist += g.rot;
        if (Math.abs(this.twist) >= GEST.ROT_START) this.turning = true;
        if (this.turning) s = this.turnAbout(from, g.rot, s);
        this.apply(s);
      }
      this.prev = now;
    }
  }
  up(e, cancel) {
    const q = this.ptrs.get(e.pointerId);
    if (!q) return;
    const lead = [...this.ptrs.keys()].indexOf(e.pointerId) < 2;
    this.ptrs.delete(e.pointerId);
    const now = clock(), still = p => Math.hypot(p.x - p.x0, p.y - p.y0) < 8, tap = !cancel && still(q) && now - q.t0 < 350;
    if (this.mode === 'two' && this.twoTap && tap && this.ptrs.size === 1) {
      const o = [...this.ptrs.values()][0];
      if (still(o)) this.twoTapAt = [(q.x + o.x) / 2, (q.y + o.y) / 2];
    }
    // a fast pinch glides on for a moment, as a fast drag does
    if (this.mode === 'pinch' && lead && !cancel) {
      const r = this.rate, n = r.length, v = n > 2 ? r.slice(1).reduce((a, m) => a + m.k, 0) / Math.max(1, r[n - 1].t - r[0].t) : 0;
      if (Math.abs(v) > 6e-4 && now - r[n - 1].t < 60) this.flick = { v: clamp(v, -GEST.GLIDE, GEST.GLIDE), P: this.planeAt(this.mid[0], this.mid[1]), t: now };
    }
    if (this.loose && this.ptrs.size < 2) this.spring();
    if (this.ptrs.size === 0) {
      if (this.flick && now - this.flick.t < 120 && !this.zAnim) this.glide = this.flick;
      this.flick = null;
      if (this.twoTapAt) { this.zoomAt(this.twoTapAt[0], this.twoTapAt[1], 2); this.twoTapAt = null; }
      else if ((this.mode === 'pan' || (this.mode === 'slide' && !this.slid)) && tap && !q.multi) this.tap(q.x, q.y, now);
      else if (this.mode === 'pan' && this.track.length > 1) {
        const a = this.track[0], b = this.track[this.track.length - 1], dt = Math.max(1, b.t - a.t);
        let sx = 0, sz = 0;
        for (const m of this.track.slice(1)) { sx += m.dx; sz += m.dz; }
        if (now - b.t < 80) this.vel = { x: sx / dt, z: sz / dt };
      }
      this.mode = null;
    } else if (lead) this.begin();
  }
  // single tap waits for a possible second tap; a double tap zooms in instead
  tap(x, y, now) {
    const L = this.lastTap;
    if (L && now - L.t < GEST.DBL_MS && Math.hypot(x - L.x, y - L.y) < GEST.DBL_PX) {
      this.lastTap = null; this.pend = null;
      this.zoomAt(x, y, 0.5);
      return;
    }
    this.lastTap = { x, y, t: now };
    this.pend = { x, y, t: now };
    if (!E.manual) setTimeout(requestRender, GEST.DBL_MS + 30);
  }
  wheel(e) {
    if (!this.enabled) return;
    e.preventDefault();
    const pend = this.zoom ? this.zoom.k : 1;   // zoom from earlier events that the smoothing has not applied yet
    this.stopAnims();
    this.loose = false;
    this.emit('start');
    const k = wheelScale(e.deltaY, e.deltaMode, e.ctrlKey), P = this.groundPt(e.clientX, e.clientY);
    this.zoom = { k: pend * k, P };
    this.emit('change');
  }
  key(e) {
    if (!this.enabled || e.altKey || e.metaKey || e.ctrlKey) return;
    const t = e.target;
    if (t && (t.closest('input, textarea, select, [contenteditable], #chat') || (t.tagName === 'BUTTON' && (e.key === ' ' || e.key === 'Enter')))) return;
    const w = this.el.clientWidth / 2, h = this.el.clientHeight / 2, step = Math.min(w, h) * 0.4;
    const act = {
      ArrowLeft: () => this.panBy(step, 0), ArrowRight: () => this.panBy(-step, 0), ArrowUp: () => this.panBy(0, step), ArrowDown: () => this.panBy(0, -step),
      '+': () => this.zoomAt(w, h, 1 / 1.5), '=': () => this.zoomAt(w, h, 1 / 1.5), '-': () => this.zoomAt(w, h, 1.5),
      q: () => this.apply(this.turnAbout(null, -Math.PI / 12)), e: () => this.apply(this.turnAbout(null, Math.PI / 12)), h: () => homeView()
    }[e.key.length === 1 ? e.key.toLowerCase() : e.key];
    if (!act) return;
    e.preventDefault();
    this.emit('start');
    act();
  }

  // ---- per frame: wheel smoothing (≈120 ms), pan and pinch inertia, auto-rotation, pending single tap ----
  update() {
    const now = clock(), dt = clamp(now - this.lastT, 0, 100);
    this.lastT = now;
    let moved = this.moved;
    this.moved = false;
    if (this.zoom) {
      const f = 1 - Math.exp(-dt / 40), lk = Math.log(this.zoom.k), part = Math.abs(lk) < 1e-4 ? lk : lk * f;
      this.apply(this.zoomAbout(this.zoom.P, Math.exp(part)));
      this.zoom.k = Math.exp(lk - part);
      if (Math.abs(lk - part) < 1e-4) this.zoom = null;
      moved = true;
    }
    if (this.vel) {
      const s = camState();
      s.x += this.vel.x * dt; s.z += this.vel.z * dt;
      this.apply(s);
      const k = Math.exp(-dt / 250);
      this.vel.x *= k; this.vel.z *= k;
      const mpp = (2 * camState().d * Math.tan((this.cam.fov * Math.PI) / 360)) / Math.max(1, this.el.clientHeight);
      if ((Math.hypot(this.vel.x, this.vel.z) * 16) / mpp < 0.2) this.vel = null;
      moved = true;
    }
    if (this.glide) {
      const g = this.glide;
      this.apply(this.zoomAbout(g.P, Math.exp(g.v * dt)));
      g.v *= Math.exp(-dt / 110);
      if (Math.abs(g.v) < 2e-4) this.glide = null;
      moved = true;
    }
    if (this.autoRotate && dt > 0) {
      const s = camState();
      s.a += ((2 * Math.PI) / 60) * this.autoRotateSpeed * (dt / 1000);
      this.apply(s);
      moved = true;
    }
    if (this.pend && now - this.pend.t >= GEST.DBL_MS) { const p = this.pend; this.pend = null; if (this.onTap) this.onTap(p.x, p.y); }
    return moved;
  }
}
