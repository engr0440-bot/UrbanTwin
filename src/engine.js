// ============ engine: white architectural model of the real city on real terrain (three.js) ============
// Performance: no post-processing; a frame is drawn only while something moves; static shadow map refitted
// when the camera rests; compact vertex formats; small buildings drawn as GPU instances. On phones the map draws a
// lighter picture while it moves and the full one when it rests, and nothing heavy waits for the first zoom: shaders
// are compiled under the loading screen and geometry goes to the graphics chip ahead of time, a little at a time.
const E = { ok: false, dirty: true, raf: 0, idle: 0, anims: [], labels: [], hoverD: -1, frameT: [], tickT: [], lastTick: 0, view: '', viewKey: '', dprMax: 2, dpr: 1, manual: !!window.__UT_MANUAL, vt: 0,
  chunks: null, blocks: [], buildId: 0, built: false, tier: 'high', K: 1.2, lastMove: 0, stat: { shadow: 0 }, lodStat: { near: 0, far: 0, maxLv: 0 },
  light: false, camT: -1e9, dprMove: 1, kMove: 1, queue: [], want: [], pump: 0, sent: 0, treesOn: true };
const clock = () => (E.manual ? E.vt : performance.now());
const COL = {
  bg: '#E7EDF0', base: '#DDE5E9', plate: '#EEF2F3', road: '#FFFFFF', rail: '#9BA8B0', water: '#A6CEE2', river: '#9AC7DF',
  park: '#CADFC4', wood: '#B4D0AA', grass: '#DAE6D5', bld: '#FFFFFF', border: '#4A6675', edge: '#12303F', sel: '#0F2A38', hov: '#12303F',
  tree1: '#6FA573', tree2: '#C3DEBB', stop: '#2B57A3', cont: '#8FA3AD'
};
const SUN = new THREE.Vector3(-0.52, 0.66, 0.54).normalize();
const PAL_N = 64;

function initEngine(host) {
  let R;
  try {
    R = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', stencil: false });
    if (!R.getContext()) throw new Error('no gl');
  } catch (e) { E.ok = false; return false; }
  E.R = R;
  R.outputColorSpace = THREE.SRGBColorSpace;
  R.toneMapping = THREE.NeutralToneMapping;
  R.toneMappingExposure = 1.0;
  // phones (also when turned sideways) start at the middle tier, tablets at their own
  const touch = (() => { try { return matchMedia('(pointer: coarse)').matches; } catch (e) { return false; } })(), phone = isPhone() || (touch && Math.min(screen.width, screen.height) < 600);
  R.shadowMap.enabled = true;
  // three.js reads the shadow map 16 or 17 times for every pixel; on phones and tablets four reads, blended, give a
  // clean edge too
  const few = phone || touch;
  if (few) THREE.ShaderChunk.shadowmap_pars_fragment = THREE.ShaderChunk.shadowmap_pars_fragment.replace(/#if defined\( SHADOWMAP_TYPE_PCF \)[\s\S]*?#elif defined\( SHADOWMAP_TYPE_PCF_SOFT \)/, SHADOW4);
  R.shadowMap.type = few ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
  R.shadowMap.autoUpdate = false;
  R.setClearColor(COL.bg, 1);
  host.appendChild(R.domElement);
  R.domElement.setAttribute('aria-label', L('Объёмная модель города', '3D model of the city', 'Қаланың көлемді моделі'));

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(COL.bg, 20000, 90000);
  E.scene = scene;
  const cam = new THREE.PerspectiveCamera(30, 1, 5, 300000);
  cam.position.set(0, 20000, 20000);
  E.cam = cam;
  scene.add(new THREE.HemisphereLight('#F4F8FB', '#D3DCE0', 0.95));
  const sun = new THREE.DirectionalLight('#FFF9F0', 2.8);
  sun.castShadow = true;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0;
  scene.add(sun, sun.target);
  E.sun = sun;

  E.palData = new Uint8Array(PAL_N * 4).fill(255);
  E.palTex = new THREE.DataTexture(E.palData, PAL_N, 1, THREE.RGBAFormat);
  E.palTex.colorSpace = THREE.SRGBColorSpace;
  E.palTex.magFilter = E.palTex.minFilter = THREE.NearestFilter;
  E.palTex.needsUpdate = true;
  E.rampData = new Uint8Array(256 * 4).fill(255);
  E.rampTex = new THREE.DataTexture(E.rampData, 256, 1, THREE.RGBAFormat);
  E.rampTex.colorSpace = THREE.SRGBColorSpace;
  E.rampTex.magFilter = E.rampTex.minFilter = THREE.LinearFilter;
  E.rampTex.needsUpdate = true;
  const blank = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, THREE.RGBAFormat);
  blank.needsUpdate = true;
  E.U = {
    rise: { value: 0 }, rc: { value: new THREE.Vector3(0, 0, 10000) }, pal: { value: E.palTex }, ramp: { value: E.rampTex },
    dim: { value: 0 }, tk: { value: 0.5 }, base: { value: new THREE.Color(COL.base) }, plate: { value: new THREE.Color(COL.plate) }, cont: { value: new THREE.Color(COL.cont) },
    dist: { value: blank }, db: { value: new THREE.Vector4(0, 0, 1, 1) }, sat: { value: blank }, sb: { value: new THREE.Vector4(0, 0, 1, 1) },
    satOn: { value: 0 }, satCh: { value: 0 }, elev: { value: 0 },
    pxk: { value: 0.001 }, pscale: { value: 600 }, dpr: { value: 1 }, stopOn: { value: 0 },
    fogC: { value: new THREE.Color(COL.bg) }, fogN: { value: 20000 }, fogF: { value: 90000 },
    greenOn: { value: 1 }, ground: { value: blank }, gb: { value: new THREE.Vector4(0, 0, 1, 1) }, gf: { value: new THREE.Vector4(1e9, 1e9, 1e9, 1e9) },
    tk2: { value: 0 }, foc: { value: blank }, fb: { value: new THREE.Vector4(0, 0, 1, 1) }, focus: { value: 0 }
  };

  const ctl = new MapCtl(cam, R.domElement);
  ctl.onTap = (x, y) => { const p = pickAt(x, y); onMapClick(p.i, p.g); };
  ctl.addEventListener('start', () => { E.view = ''; cancelFly(); if (ctl.autoRotate) { ctl.autoRotate = false; const b = $('#bOrbit'); if (b) b.setAttribute('aria-pressed', 'false'); } requestRender(); });
  ctl.addEventListener('change', requestRender);
  E.ctl = ctl;

  // nothing in the scene changes its place, so three.js need not work the matrices out again every frame (still())
  scene.updateMatrixWorld(true);
  scene.matrixWorldAutoUpdate = false;
  // a scene that draws nothing: rendering it makes three.js send a geometry to the graphics chip (sendGeo)
  const wm = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ colorWrite: false, depthTest: false, depthWrite: false }));
  wm.frustumCulled = false;
  E.warm = { s: new THREE.Scene(), m: wm, cam: new THREE.Camera(), rt: new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false }), render: R.render };
  E.warm.s.add(wm);

  E.host = host;
  setTier(phone ? 'mid' : touch ? 'tablet' : 'high');
  new ResizeObserver(resize).observe(host);
  resize();
  bindPointer(R.domElement);
  R.domElement.addEventListener('webglcontextlost', ev => { ev.preventDefault(); toast(L('Видеокарта сбросила 3D. Обновите страницу.', 'The GPU reset the 3D view. Reload the page.', 'Бейнекарта 3D көріністі тастап жіберді. Бетті жаңартыңыз.')); });
  E.ok = true;
  requestRender();
  return true;
}

// quality tiers: at rest the pixel ratio cap, K (the pixels a building must span to be drawn) and the shadow map's
// side; `move` is what a moving map is drawn with: its own pixel ratio cap and k, which multiplies K. A step down
// changes numbers only and never the shaders: compiling them again in the middle of a gesture froze the very phones it
// was for.
const TIERS = {
  high: { dpr: 2, K: LOD.K.high, shadow: 4096, move: { dpr: 2, k: 1 }, next: 'mid' },
  tablet: { dpr: 2, K: LOD.K.high, shadow: 3072, move: { dpr: 1.25, k: 1.5 }, next: 'mid' },
  mid: { dpr: 1.5, K: LOD.K.mid, shadow: 2048, move: { dpr: 1, k: 1.5 }, next: 'low' },
  low: { dpr: 1.25, K: LOD.K.low, shadow: 2048, move: { dpr: 0.75, k: 1.6 }, next: 'min' },
  min: { dpr: 1, K: LOD.K.low * 1.4, shadow: 2048, move: { dpr: 0.6, k: 2.2 } }
};
const REST_MS = 300; // how long the camera must be still before the full picture comes back
function setTier(name) {
  const t = TIERS[name], R = E.R, own = window.devicePixelRatio || 1, size = Math.min(t.shadow, R.capabilities.maxTextureSize);
  E.tier = name; E.K = t.K;
  E.dprMax = Math.min(own, t.dpr); E.dprMove = Math.min(own, t.move.dpr); E.kMove = t.move.k;
  E.dpr = 0; setDpr(E.light ? E.dprMove : E.dprMax);
  if (E.sun.shadow.mapSize.x !== size) { E.sun.shadow.mapSize.set(size, size); if (E.sun.shadow.map) { E.sun.shadow.map.dispose(); E.sun.shadow.map = null; } }
  // the weakest phones keep the light and drop the shadows
  E.sun.shadow.intensity = name === 'min' ? 0 : 1;
  R.shadowMap.needsUpdate = name !== 'min';
  if (E.cam) resize();
}
function setDpr(v) { if (E.dpr === v) return; E.dpr = v; E.R.setPixelRatio(v); E.U.dpr.value = v; }
function stepDownTier() { const n = TIERS[E.tier].next; if (n) setTier(n); }
// a mesh that never moves: its matrices are worked out once
function still(m) { m.updateMatrixWorld(true); m.matrixAutoUpdate = false; return m; }
// four shadow-map reads with bilinear weights, in place of the seventeen of three.js's PCF
const SHADOW4 = `#if defined( SHADOWMAP_TYPE_PCF )
			vec2 texelSize = vec2( 1.0 ) / shadowMapSize;
			vec2 f = fract( shadowCoord.xy * shadowMapSize + 0.5 );
			vec2 uv = shadowCoord.xy - f * texelSize;
			shadow = mix(
				mix( texture2DCompare( shadowMap, uv, shadowCoord.z ), texture2DCompare( shadowMap, uv + vec2( texelSize.x, 0.0 ), shadowCoord.z ), f.x ),
				mix( texture2DCompare( shadowMap, uv + vec2( 0.0, texelSize.y ), shadowCoord.z ), texture2DCompare( shadowMap, uv + texelSize, shadowCoord.z ), f.x ), f.y );
		#elif defined( SHADOWMAP_TYPE_PCF_SOFT )`;

function resize() {
  if (!E.R) return;
  const w = E.host.clientWidth || innerWidth, h = E.host.clientHeight || innerHeight;
  E.R.setSize(w, h, false);
  E.R.domElement.style.width = w + 'px';
  E.R.domElement.style.height = h + 'px';
  E.cam.aspect = w / Math.max(1, h);
  E.cam.updateProjectionMatrix();
  const t2 = 2 * Math.tan((E.cam.fov * Math.PI) / 360);
  E.U.pxk.value = t2 / Math.max(1, h);
  E.U.pscale.value = h / t2;
  E.W = w; E.H = h;
  reframeSoon();
  requestRender();
}

// ---------------- terrain ----------------
// tensor grid: fine inside the city box, coarse outside; heights relative to the city base level
function axisSpec(half, inner, fine, coarse) {
  const a = [];
  for (let v = -half; v < -inner - 1; v += coarse) a.push(v);
  for (let v = -inner; v < inner - 1; v += fine) a.push(v);
  for (let v = inner; v <= half + 0.5; v += coarse) a.push(v);
  return { a: Float32Array.from(a), half, inner, fine, coarse, n0: Math.ceil((half - inner - 1) / coarse), n1: Math.ceil((2 * inner - 1) / fine) };
}
function axisIdx(S2, v) {
  const a = S2.a, n = a.length;
  if (v <= a[0]) return 0;
  if (v >= a[n - 1]) return n - 2;
  let i;
  if (v < -S2.inner) i = Math.floor((v + S2.half) / S2.coarse);
  else if (v < S2.inner) i = S2.n0 + Math.floor((v + S2.inner) / S2.fine);
  else i = S2.n0 + S2.n1 + Math.floor((v - S2.inner) / S2.coarse);
  i = clamp(i, 0, n - 2);
  while (i > 0 && a[i] > v) i--;
  while (i < n - 2 && a[i + 1] <= v) i++;
  return i;
}
function hT(x, z) {
  const T = E.T;
  if (!T) return 0;
  const i = axisIdx(T.ax, x), j = axisIdx(T.ax, z), a = T.ax.a, n = a.length;
  const fx = clamp((x - a[i]) / (a[i + 1] - a[i]), 0, 1), fz = clamp((z - a[j]) / (a[j + 1] - a[j]), 0, 1), h = T.h;
  const ha = h[j * n + i], hb = h[j * n + i + 1], hc = h[(j + 1) * n + i + 1], hd = h[(j + 1) * n + i];
  return fx >= fz ? ha + (hb - ha) * fx + (hc - hb) * fz : ha + (hd - ha) * fz + (hc - hd) * fx;
}
function buildTerrain(C) {
  const D = C.dem, half = D ? D.half : 30000;
  const ax = axisSpec(half, Math.min(half - 2000, 19000), isPhone() ? 170 : 115, isPhone() ? 520 : 400);
  const a = ax.a, n = a.length, h = new Float32Array(n * n);
  const edge = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const v = D ? demAt(D, a[i], a[j]) : 0;
    h[j * n + i] = v;
    if (i === 0 || j === 0 || i === n - 1 || j === n - 1) edge.push(v);
  }
  edge.sort((p, q) => p - q);
  const hEdge = edge.length ? edge[Math.floor(edge.length / 2)] : 0, fade = 6000;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const d = half - Math.max(Math.abs(a[i]), Math.abs(a[j]));
    if (d < fade) { const t = clamp(d / fade, 0, 1), s = t * t * (3 - 2 * t); h[j * n + i] = hEdge + (h[j * n + i] - hEdge) * s; }
  }
  E.T = { ax, h, hEdge };
  const pos = new Float32Array(n * n * 3), nor = new Float32Array(n * n * 3);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i;
    pos[k * 3] = a[i]; pos[k * 3 + 1] = h[k]; pos[k * 3 + 2] = a[j];
    const i0 = Math.max(0, i - 1), i1 = Math.min(n - 1, i + 1), j0 = Math.max(0, j - 1), j1 = Math.min(n - 1, j + 1);
    const dx = (h[j * n + i1] - h[j * n + i0]) / (a[i1] - a[i0]), dz = (h[j1 * n + i] - h[j0 * n + i]) / (a[j1] - a[j0]);
    const l = Math.hypot(dx, 1, dz);
    nor[k * 3] = -dx / l; nor[k * 3 + 1] = 1 / l; nor[k * 3 + 2] = -dz / l;
  }
  // the ground is drawn in tiles over one set of vertices, so close up only the few under the view are drawn
  const TL = 6, mat = terrainMat(), pa = new THREE.BufferAttribute(pos, 3), na = new THREE.BufferAttribute(nor, 3), Ix = n * n > 65535 ? Uint32Array : Uint16Array;
  const cut = k => Math.round(((n - 1) * k) / TL);
  for (let tj = 0; tj < TL; tj++) for (let ti = 0; ti < TL; ti++) {
    const i0 = cut(ti), i1 = cut(ti + 1), j0 = cut(tj), j1 = cut(tj + 1), idx = new Ix((i1 - i0) * (j1 - j0) * 6);
    let q = 0, lo = Infinity, hi = -Infinity;
    for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
      const A = j * n + i, B = A + 1, Cc = A + n + 1, Dd = A + n;
      idx[q++] = A; idx[q++] = Cc; idx[q++] = B;
      idx[q++] = A; idx[q++] = Dd; idx[q++] = Cc;
      const v = h[A], w = h[Cc];
      if (v < lo) lo = v; if (v > hi) hi = v; if (w < lo) lo = w; if (w > hi) hi = w;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', pa); g.setAttribute('normal', na);
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    const cx = (a[i0] + a[i1]) / 2, cz = (a[j0] + a[j1]) / 2, cy = (lo + hi) / 2;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, cy, cz), Math.hypot(a[i1] - cx, hi - cy, a[j1] - cz) + 60);
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = true; m.castShadow = !!(D && D.max > 150);
    m.renderOrder = 0;
    E.city.add(still(m));
  }
  // apron beyond the terrain
  const R0 = half, R1 = 400000, y = hEdge - 0.5;
  const ap = new Float32Array([-R1, y, -R1, R1, y, -R1, R1, y, -R0, -R1, y, -R0, -R1, y, R0, R1, y, R0, R1, y, R1, -R1, y, R1, -R1, y, -R0, -R0, y, -R0, -R0, y, R0, -R1, y, R0, R0, y, -R0, R1, y, -R0, R1, y, R0, R0, y, R0]);
  const ai = [0, 3, 2, 0, 2, 1, 4, 7, 6, 4, 6, 5, 8, 11, 10, 8, 10, 9, 12, 15, 14, 12, 14, 13];
  const ag = new THREE.BufferGeometry();
  ag.setAttribute('position', new THREE.BufferAttribute(ap, 3));
  ag.setIndex(ai);
  const am = new THREE.MeshLambertMaterial({ color: COL.base, flatShading: true, side: THREE.DoubleSide });
  // the apron lies beyond the whole fade: it takes the background as fully as the farthest land does
  am.onBeforeCompile = sh => {
    sh.uniforms.uFocus = E.U.focus;
    sh.vertexShader = NFIX(sh.vertexShader);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uFocus;')
      .replace('#include <fog_fragment>', '#include <fog_fragment>\n#ifdef USE_FOG\ngl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, uFocus);\n#endif');
  };
  am.customProgramCacheKey = () => 'ut-apron';
  E.city.add(still(new THREE.Mesh(ag, am)));
}

// ---------------- materials ----------------
const NFIX = vs => vs.replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);');
const SATFN = `uniform sampler2D uSat; uniform vec4 uSB; uniform sampler2D uRamp; uniform float uSatOn; uniform float uSatCh;`;
// the land around the city fades into the page's background with distance from the city (field built in focusField)
const FOCPARS = 'uniform sampler2D uFoc; uniform vec4 uFB; uniform float uFocus; float gFoc;';
const FOCAT = p => `{ vec2 fu = (${p}.xz - uFB.xy) * uFB.zw; float fe = (fu.x > 0.0 && fu.y > 0.0 && fu.x < 1.0 && fu.y < 1.0) ? texture2D(uFoc, fu).r : 1.0; gFoc = smoothstep(0.0, 1.0, fe) * uFocus; }`;
const FOCFRAG = '#include <fog_fragment>\n#ifdef USE_FOG\ngl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, gFoc);\n#endif';
function terrainMat() {
  const m = new THREE.MeshLambertMaterial({ color: COL.base });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uDist: E.U.dist, uDB: E.U.db, uPal: E.U.pal, uK: E.U.tk, uBase: E.U.base, uPlate: E.U.plate, uCont: E.U.cont, uElev: E.U.elev, uSat: E.U.sat, uSB: E.U.sb, uRamp: E.U.ramp, uSatOn: E.U.satOn, uSatCh: E.U.satCh,
      uGround: E.U.ground, uGB: E.U.gb, uGF: E.U.gf, uGreenOn: E.U.greenOn, uK2: E.U.tk2, uFoc: E.U.foc, uFB: E.U.fb, uFocus: E.U.focus, uGrass: { value: new THREE.Color(COL.grass) }, uPark: { value: new THREE.Color(COL.park) }, uWood: { value: new THREE.Color(COL.wood) }, uWater: { value: new THREE.Color(COL.water) }, uRoad: { value: new THREE.Color(COL.road) } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D uDist; uniform vec4 uDB; uniform sampler2D uPal; uniform float uK; uniform vec3 uBase; uniform vec3 uPlate; uniform vec3 uCont; uniform float uElev;
uniform sampler2D uGround; uniform vec4 uGB; uniform vec4 uGF; uniform float uGreenOn; uniform vec3 uGrass; uniform vec3 uPark; uniform vec3 uWood; uniform vec3 uWater; uniform vec3 uRoad;
uniform float uK2; ${FOCPARS}
${SATFN}
varying vec3 vW;`).replace('#include <color_fragment>', `#include <color_fragment>
{ vec2 du = (vW.xz - uDB.xy) * uDB.zw;
  float inb = step(0.0, du.x) * step(0.0, du.y) * step(du.x, 1.0) * step(du.y, 1.0);
  float did = inb > 0.5 ? floor(texture2D(uDist, du).r * 255.0 + 0.5) : 255.0;
  vec3 col = uBase;
  vec4 pc = vec4(0.0);
  if (did < 254.5) {
    col = uPlate;
    float em = 1.0;
    if (did < 249.5) { pc = texture2D(uPal, vec2((did + 0.5) / ${PAL_N}.0, 0.5)); em = pc.a; col = mix(uPlate, pc.rgb, uK * mix(0.22, 1.0, pc.a)); }
    if (uSatOn > 0.5) { vec4 s = texture2D(uSat, (vW.xz - uSB.xy) * uSB.zw); if (s.b > 0.5) { vec3 rc = texture2D(uRamp, vec2(mix(s.r, s.g, uSatCh), 0.5)).rgb; col = mix(uPlate, rc, 0.9 * mix(0.3, 1.0, em)); } }
  } else {
    float hh = (vW.y + uElev) / 50.0; float fw = max(fwidth(hh), 1e-4);
    float ln = 1.0 - smoothstep(0.0, 1.3, abs(fract(hh + 0.5) - 0.5) / fw);
    float major = 1.0 - smoothstep(0.0, 1.3, abs(fract(hh / 5.0 + 0.5) - 0.5) / (fw / 5.0));
    col = mix(col, uCont, clamp(ln * 0.28 + major * 0.32, 0.0, 0.5) * (1.0 - smoothstep(0.35, 0.9, fw)));
  }
  vec2 gu = (vW.xz - uGB.xy) * uGB.zw;
  if (gu.x > 0.0 && gu.y > 0.0 && gu.x < 1.0 && gu.y < 1.0) {
    vec4 gt = texture2D(uGround, gu);
    float dc = length(vW - cameraPosition), fg = smoothstep(uGF.x, uGF.y, dc), fr = smoothstep(uGF.z, uGF.w, dc);
    float sh = gt.r / max(gt.g, 0.004);
    vec3 gc = sh < 0.667 ? mix(uGrass, uPark, clamp((sh - 0.333) * 3.0, 0.0, 1.0)) : mix(uPark, uWood, clamp((sh - 0.667) * 3.0, 0.0, 1.0));
    col = mix(col, gc, gt.g * fg * uGreenOn);
    col = mix(col, uWater, gt.b * fg);
    col = mix(col, uRoad, gt.a * fr);
  }
  if (did < 249.5 && uSatOn < 0.5) col = mix(col, pc.rgb, uK2 * pc.a);
  ${FOCAT('vW')}
  diffuseColor.rgb = col; }`).replace('#include <fog_fragment>', FOCFRAG);
  };
  m.customProgramCacheKey = () => 'ut-terrain';
  return m;
}
// every flat layer of a chunk in one draw: ribbons widen to a minimum on-screen width; overlap is settled by a
// per-class depth bias (same units as polygonOffset), so the order of triangles in the buffer does not matter
function flatMat() {
  const F = flatTable(), pad = (a, v) => a.concat(Array(20 - a.length).fill(v));
  const uW = { value: pad(F.map(f => f.w), 1) }, uP = { value: pad(F.map(f => f.px), 1) }, uPr = { value: pad(F.map(f => f.pr), 0) };
  const uC = { value: pad(F.map(f => new THREE.Color(f.col)), new THREE.Color('#ffffff')) };
  const m = new THREE.MeshLambertMaterial({ color: '#ffffff', flatShading: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -3, side: THREE.DoubleSide });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uW, uP, uC, uPr, uPxK: E.U.pxk, uFoc: E.U.foc, uFB: E.U.fb, uFocus: E.U.focus });
    sh.vertexShader = NFIX(sh.vertexShader).replace('#include <common>', '#include <common>\nattribute vec4 ex; uniform float uW[20]; uniform float uP[20]; uniform vec3 uC[20]; uniform float uPr[20]; uniform float uPxK; varying vec3 vRC; varying vec3 vWf;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
int ci = int(ex.z + 0.5);
{ float dc = length(cameraPosition - transformed); float hw = 0.5 * max(uW[ci], uP[ci] * dc * uPxK);
  transformed.x += ex.x / 64.0 * hw; transformed.z += ex.y / 64.0 * hw; vRC = uC[ci]; vWf = (modelMatrix * vec4(transformed, 1.0)).xyz; }`)
      .replace('#include <project_vertex>', '#include <project_vertex>\ngl_Position.z -= (3.0 + uPr[ci] * 3.0) * 1.2e-7 * gl_Position.w;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vRC; varying vec3 vWf; ${FOCPARS}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\ndiffuseColor.rgb = vRC; ${FOCAT('vWf')}`).replace('#include <fog_fragment>', FOCFRAG);
  };
  m.customProgramCacheKey = () => 'ut-flat';
  return m;
}
const RISE = `float rr = length(wxz - uRC.xy) / uRC.z; float tt = clamp(uRise * 1.9 - rr * 0.9, 0.0, 1.0); tt = tt * tt * (3.0 - 2.0 * tt); tt = max(tt, 0.002);`;
const BLDFRAG = `#include <color_fragment>
{ vec4 pc = texture2D(uPal, vec2((vDid + 0.5) / ${PAL_N}.0, 0.5));
  if (uSatOn > 0.5 && uSatCh < 0.5) { vec3 fn = normalize(cross(dFdx(vWb), dFdy(vWb))); if (abs(fn.y) > 0.6) { vec4 s = texture2D(uSat, (vWb.xz - uSB.xy) * uSB.zw); if (s.b > 0.5) diffuseColor.rgb = mix(diffuseColor.rgb, texture2D(uRamp, vec2(s.r, 0.5)).rgb, 0.72); } }
  diffuseColor.rgb *= mix(1.0, 0.8, uDim * (1.0 - pc.a));
  diffuseColor.rgb *= mix(0.7, 1.0, smoothstep(0.0, 7.0, vY)); }`;
function bldMat() {
  const m = new THREE.MeshLambertMaterial({ color: COL.bld, flatShading: true });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uRise: E.U.rise, uRC: E.U.rc, uPal: E.U.pal, uDim: E.U.dim, uSat: E.U.sat, uSB: E.U.sb, uRamp: E.U.ramp, uSatOn: E.U.satOn, uSatCh: E.U.satCh });
    sh.vertexShader = NFIX(sh.vertexShader).replace('#include <common>', '#include <common>\nattribute float did; attribute float by; uniform float uRise; uniform vec3 uRC; varying float vDid; varying float vY; varying vec3 vWb;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
{ vec2 wxz = (modelMatrix * vec4(transformed, 1.0)).xz; ${RISE} transformed.y = by + (transformed.y - by) * tt; vDid = did; vY = (transformed.y - by) * 0.1; vWb = (modelMatrix * vec4(transformed, 1.0)).xyz; }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D uPal; uniform float uDim; ${SATFN} varying float vDid; varying float vY; varying vec3 vWb;`).replace('#include <color_fragment>', BLDFRAG);
  };
  m.customProgramCacheKey = () => 'ut-bld';
  return m;
}
function bldDepthMat() {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uRise: E.U.rise, uRC: E.U.rc });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float by; uniform float uRise; uniform vec3 uRC;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n{ vec2 wxz = (modelMatrix * vec4(transformed, 1.0)).xz; ${RISE} transformed.y = by + (transformed.y - by) * tt; }`);
  };
  m.customProgramCacheKey = () => 'ut-bld-depth';
  return m;
}
const BOXV = `vec3 transformed;
{ float c = cos(iS.z), s = sin(iS.z); vec2 q = vec2(position.x * iS.x, position.z * iS.y); vec2 wxz = iP.xy;
  ${RISE} float b0 = iP.z - 0.4; float y = b0 + position.y * (iP.z + iP.w - b0) * tt;
  transformed = vec3(iP.x + q.x * c - q.y * s, y, iP.y + q.x * s + q.y * c); }`;
function boxMat() {
  const m = new THREE.MeshLambertMaterial({ color: COL.bld, flatShading: true });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uRise: E.U.rise, uRC: E.U.rc, uPal: E.U.pal, uDim: E.U.dim, uSat: E.U.sat, uSB: E.U.sb, uRamp: E.U.ramp, uSatOn: E.U.satOn, uSatCh: E.U.satCh });
    sh.vertexShader = NFIX(sh.vertexShader).replace('#include <common>', '#include <common>\nattribute vec4 iP; attribute vec3 iS; attribute float iD; uniform float uRise; uniform vec3 uRC; varying float vDid; varying float vY; varying vec3 vWb;')
      .replace('#include <begin_vertex>', BOXV + '\nvDid = iD; vY = transformed.y - iP.z; vWb = transformed;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D uPal; uniform float uDim; ${SATFN} varying float vDid; varying float vY; varying vec3 vWb;`).replace('#include <color_fragment>', BLDFRAG);
  };
  m.customProgramCacheKey = () => 'ut-box';
  return m;
}
function boxDepthMat() {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uRise: E.U.rise, uRC: E.U.rc });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 iP; attribute vec3 iS; uniform float uRise; uniform vec3 uRC;').replace('#include <begin_vertex>', BOXV);
  };
  m.customProgramCacheKey = () => 'ut-box-depth';
  return m;
}
// ribbons draped on the terrain with a minimum on-screen width: roads, rivers, rails, borders
function ribbonMat(widths, pxs, colors, order) {
  const m = new THREE.MeshLambertMaterial({ color: '#ffffff', flatShading: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -(3 + order * 3), side: THREE.DoubleSide });
  const uW = { value: widths.concat(Array(8 - widths.length).fill(1)) }, uP = { value: pxs.concat(Array(8 - pxs.length).fill(1)) };
  const uC = { value: colors.concat(Array(8 - colors.length).fill('#ffffff')).map(c => new THREE.Color(c)) };
  m.userData = { uW, uP, uC };
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uW, uP, uC, uPxK: E.U.pxk, uFoc: E.U.foc, uFB: E.U.fb, uFocus: E.U.focus });
    sh.vertexShader = NFIX(sh.vertexShader).replace('#include <common>', '#include <common>\nattribute vec4 ex; uniform float uW[8]; uniform float uP[8]; uniform vec3 uC[8]; uniform float uPxK; varying vec3 vRC; varying vec3 vWf;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
{ int ci = int(ex.z + 0.5); float dc = length(cameraPosition - transformed); float hw = 0.5 * max(uW[ci], uP[ci] * dc * uPxK);
  transformed.x += ex.x / 64.0 * hw; transformed.z += ex.y / 64.0 * hw; vRC = uC[ci]; vWf = (modelMatrix * vec4(transformed, 1.0)).xyz; }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vRC; varying vec3 vWf; ${FOCPARS}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\ndiffuseColor.rgb = vRC; ${FOCAT('vWf')}`).replace('#include <fog_fragment>', FOCFRAG);
  };
  m.customProgramCacheKey = () => 'ut-rib';
  return m;
}
// trees and stops are points: their sizes are in CSS pixels times the pixel ratio, so a tree is as large as it should be
// on every screen, and stays so when a moving map is drawn with fewer pixels
function treeMat() {
  return new THREE.ShaderMaterial({
    uniforms: { uS: E.U.pscale, uR: E.U.dpr, uRise: E.U.rise, uC1: { value: new THREE.Color(COL.tree1) }, uC2: { value: new THREE.Color(COL.tree2) }, fogC: E.U.fogC, fogN: E.U.fogN, fogF: E.U.fogF },
    vertexShader: `attribute float sz; uniform float uS; uniform float uR; uniform float uRise; varying float vF; varying float vK;
void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; float s = sz * uS / max(1.0, -mv.z);
gl_PointSize = s < 2.2 ? 0.0 : clamp(s, 2.2, 90.0) * uR * smoothstep(0.35, 0.9, uRise); vF = -mv.z; vK = fract(position.x * 0.137 + position.z * 0.071); }`,
    fragmentShader: `uniform vec3 uC1; uniform vec3 uC2; uniform vec3 fogC; uniform float fogN; uniform float fogF; varying float vF; varying float vK;
void main(){ vec2 p = gl_PointCoord * 2.0 - 1.0; float r2 = dot(p, p); if (r2 > 1.0) discard;
vec3 n = vec3(p.x, -p.y, sqrt(1.0 - r2)); float l = clamp(0.5 + 0.55 * dot(n, normalize(vec3(-0.5, 0.6, 0.65))), 0.0, 1.0);
vec3 c = mix(uC1, uC2, l * (0.8 + 0.2 * vK)); c = mix(c, fogC, smoothstep(fogN, fogF, vF)); gl_FragColor = vec4(c, 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`
  });
}
function dotMat(color) {
  return new THREE.ShaderMaterial({
    uniforms: { uS: E.U.pscale, uR: E.U.dpr, uOn: E.U.stopOn, uC: { value: new THREE.Color(color) } },
    vertexShader: `uniform float uS; uniform float uR; uniform float uOn; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(16.0 * uS / max(1.0, -mv.z), 3.5, 15.0) * uR * uOn; }`,
    fragmentShader: `uniform vec3 uC; void main(){ vec2 p = gl_PointCoord * 2.0 - 1.0; float r = dot(p, p); if (r > 1.0) discard; gl_FragColor = vec4(r > 0.42 ? vec3(1.0) : uC, 1.0);
#include <colorspace_fragment>
}`,
    depthTest: true, depthWrite: false
  });
}

// ---------------- meshes ----------------
function addMesh(geo, mat, ro, shadow) {
  const m = new THREE.Mesh(geo, mat);
  m.renderOrder = ro;
  m.frustumCulled = false;
  if (shadow) m.receiveShadow = true;
  E.city.add(m);
  return still(m);
}

// scatter model trees in parks and woods (plus trees mapped individually)
function treePoints(C) {
  const cap = isPhone() ? 24000 : 60000, out = [], sz = [];
  const r = mulberry(hstr(C.meta.id + 'trees'));
  const push = (x, z, s) => { out.push(x, hT(x, z) + s * 0.62, z); sz.push(s); };
  const T = C.trees;
  for (let i = 0; i < T.length && out.length / 3 < cap * 0.4; i += 2) push(T[i], T[i + 1], 7 + r() * 4);
  const layers = [['wood', 110, 11], ['park', 200, 9], ['grass', 1600, 8]];
  const budget = cap - out.length / 3;
  let total = 0;
  for (const [k, dens] of layers) for (const p of C.green[k] || []) total += Math.abs(ringArea(p[0])) / dens;
  const keep = total > budget ? budget / total : 1;
  for (const [k, dens, s0] of layers) {
    for (const p of C.green[k] || []) {
      const A = Math.abs(ringArea(p[0])), want = (A / dens) * keep;
      if (want < 0.6) continue;
      const bb = ringsBBox([p[0]]), step = Math.sqrt(A / want);
      for (let x = bb[0] + step * r(); x < bb[2]; x += step) for (let z = bb[1] + step * r(); z < bb[3]; z += step) {
        const jx = x + (r() - 0.5) * step * 0.8, jz = z + (r() - 0.5) * step * 0.8;
        if (pointInRings(jx, jz, p)) push(jx, jz, s0 * (0.75 + r() * 0.5));
      }
    }
  }
  return { pos: new Float32Array(out), sz: new Float32Array(sz) };
}

// ---------------- city build ----------------
const nextFrame = () => new Promise(res => requestAnimationFrame(() => res()));
function disposeCity() {
  if (!E.city) return;
  E.city.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m.dispose()); });
  E.scene.remove(E.city);
  ['distTex', 'satTex', 'focusTex'].forEach(k => { if (E[k]) { E[k].dispose(); E[k] = null; } });
  E.U.focus.value = 0;
  if (E.ground) { E.ground.tex.dispose(); E.ground = null; }
  E.city = null; E.selMesh = null; E.hovMesh = null; E.hl = null; E.chunks = null; E.blocks = []; E.treePts = null; E.T = null; E.built = false;
  clearTimeout(E.pump); E.pump = 0; E.queue = []; E.want = []; E.sent = 0;
  E.frameT.length = 0;
}
// distance from the city's footprint (districts and the city region), on a coarse grid with a margin wide enough for
// the whole fade: 0 on the city, 255 at `fall` metres and beyond, where the land has become the page background
function focusField(G, zones) {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const d of zones) for (const r of d.rings) for (let i = 0; i < r.length; i += 2) { if (r[i] < x0) x0 = r[i]; if (r[i] > x1) x1 = r[i]; if (r[i + 1] < z0) z0 = r[i + 1]; if (r[i + 1] > z1) z1 = r[i + 1]; }
  const fall = clamp((0.34 * Math.hypot(x1 - x0, z1 - z0)) / 2, 2500, 7000);
  const k = 8, cs = G.cs * k, m = Math.ceil((fall * 1.4) / cs);
  const w = Math.ceil(G.W / k) + 2 * m, h = Math.ceil(G.H / k) + 2 * m, d = new Float32Array(w * h).fill(1e9), g = G.g;
  // four cells of every 8×8 block decide whether the block is city: enough for a soft edge, and a 16th of the work
  // of reading the whole fine grid (millions of cells for Almaty, a long task while the city loads)
  const bw = Math.ceil(G.W / k), bh = Math.ceil(G.H / k), q = k >> 1;
  for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) {
    const r0 = by * k, c0 = bx * k, r1 = Math.min(r0 + q, G.H - 1), c1 = Math.min(c0 + q, G.W - 1);
    if (g[r0 * G.W + c0] <= 250 || g[r0 * G.W + c1] <= 250 || g[r1 * G.W + c0] <= 250 || g[r1 * G.W + c1] <= 250) d[(by + m) * w + bx + m] = 0;
  }
  const D = Math.SQRT2;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x; let v = d[i];
    if (x > 0 && d[i - 1] + 1 < v) v = d[i - 1] + 1;
    if (y > 0) { if (d[i - w] + 1 < v) v = d[i - w] + 1; if (x > 0 && d[i - w - 1] + D < v) v = d[i - w - 1] + D; if (x < w - 1 && d[i - w + 1] + D < v) v = d[i - w + 1] + D; }
    d[i] = v;
  }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) {
    const i = y * w + x; let v = d[i];
    if (x < w - 1 && d[i + 1] + 1 < v) v = d[i + 1] + 1;
    if (y < h - 1) { if (d[i + w] + 1 < v) v = d[i + w] + 1; if (x < w - 1 && d[i + w + 1] + D < v) v = d[i + w + 1] + D; if (x > 0 && d[i + w - 1] + D < v) v = d[i + w - 1] + D; }
    d[i] = v;
  }
  const px = new Uint8Array(w * h);
  for (let i = 0; i < px.length; i++) px[i] = Math.min(255, Math.round(((d[i] * cs) / fall) * 255));
  return { px, w, h, x0: G.x0 - m * cs, z0: G.z0 - m * cs, cs, fall };
}
const unionBB = list => { const b = new Float32Array([Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]); for (const x of list) for (let q = 0; q < 3; q++) { if (x[q] < b[q]) b[q] = x[q]; if (x[q + 3] > b[q + 3]) b[q + 3] = x[q + 3]; } return b; };
const box3 = bb => new THREE.Box3(new THREE.Vector3(bb[0], bb[1], bb[2]), new THREE.Vector3(bb[3], bb[4], bb[5]));
function bldMesh(r, mat, dmat, ox, oz, u, far) {
  const m = new THREE.Mesh(r.geo, mat);
  m.position.set(ox, 0, oz); m.scale.set(u, 0.1, u);
  m.castShadow = !far; m.receiveShadow = !far; m.customDepthMaterial = dmat;
  m.renderOrder = 20; m.frustumCulled = false; m.visible = false;
  m.userData = { sz: r.sz, cum: r.cum, bb: r.bb };
  E.city.add(m);
  return still(m);
}
function boxMesh(r, mat, dmat) {
  const m = new THREE.Mesh(r.geo, mat);
  m.castShadow = true; m.receiveShadow = true; m.customDepthMaterial = dmat;
  m.renderOrder = 20; m.frustumCulled = false; m.visible = false;
  m.userData = { sz: r.sz, bb: r.bb, n: r.geo.instanceCount };
  E.city.add(m);
  return still(m);
}
function flatMesh(r, mat, far) {
  const m = new THREE.Mesh(r.geo, mat);
  m.renderOrder = 5; m.receiveShadow = !far; m.frustumCulled = false; m.visible = false;
  m.userData = { lv: r.lv, n: r.n, bb: r.bb, src: r };
  E.city.add(m);
  return still(m);
}
// ---------------- geometry goes to the graphics chip ahead of time ----------------
// three.js sends a mesh's buffers when it first draws the mesh. The first zoom over a big city used to need 20 MB and
// more within a few frames, and the map stopped under the fingers. Now chunks are sent in advance, those in view first:
// a couple of megabytes at a time while the map rests, less while it moves. Until its chunks are in, a block of the city
// keeps the look it has from afar.
function sendGeo(g) {
  const W = E.warm, R = E.R, start = g.drawRange.start, count = g.drawRange.count;
  g.setDrawRange(0, 0);
  W.m.geometry = g;
  R.setRenderTarget(W.rt);
  W.render.call(R, W.s, W.cam);
  R.setRenderTarget(null);
  g.setDrawRange(start, count);
}
const geoBytes = g => Object.values(g.attributes).reduce((s, a) => s + a.array.byteLength, 0) + (g.index ? g.index.array.byteLength : 0);
function sendChunk(c) {
  let n = 0;
  for (const m of [c.poly, c.box, c.flat]) if (m) { n += geoBytes(m.geometry); sendGeo(m.geometry); }
  c.up = true;
  if (--c.block.cold === 0) requestRender();
  return n;
}
// the next chunk to send: what the view is waiting for (want), then the rest of the city, nearest to its centre first.
// A phone with little memory gets only the part around the centre ahead of time
const AHEAD = navigator.deviceMemory && navigator.deviceMemory <= 3 ? 24e6 : 120e6;
function nextChunk() {
  for (const q of E.sent < AHEAD ? [E.want, E.queue] : [E.want]) while (q.length) { const c = q.shift(); if (!c.up) return c; }
  return null;
}
function pumpGeo() {
  E.pump = 0;
  if (!E.city) return;
  let left = E.light || E.fly || E.ctl.ptrs.size ? 0.7e6 : 2.4e6;
  for (let c; left > 0 && (c = nextChunk());) { const n = sendChunk(c); left -= n; E.sent += n; }
  if (E.want.length || (E.queue.length && E.sent < AHEAD)) E.pump = setTimeout(pumpGeo, 24);
}
const pumpSoon = () => { if (!E.pump) E.pump = setTimeout(pumpGeo, 0); };
// blocks that came close before all their chunks are in, the one nearest to the middle of the screen first
function wantBlocks(list) {
  const t = E.ctl.target, away = B => boxDist(t.x, t.y, t.z, B.bb);
  E.want = list.sort((a, b) => away(a) - away(b)).flatMap(B => B.chunks.filter(c => !c.up));
  pumpSoon();
}
// every shader the near view needs is compiled now, under the loading screen: one building, box and road of no size
function warmShaders(bm, dm, xm, xdm, fm, tm) {
  const f = (n, k) => new THREE.BufferAttribute(new Float32Array(n * k), k), tri = () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', f(3, 3)); return g; };
  const a = tri(); a.setAttribute('did', f(3, 1)); a.setAttribute('by', f(3, 1));
  const b = new THREE.InstancedBufferGeometry(); b.setAttribute('position', f(3, 3));
  [['iP', 4], ['iS', 3], ['iD', 1]].forEach(([n, k]) => b.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(k), k)));
  b.instanceCount = 1;
  const c = tri(); c.setAttribute('ex', f(3, 4));
  const out = [[a, bm, dm], [b, xm, xdm], [c, fm, null]].map(([g, m, d]) => { const o = addMesh(g, m, 0, true); if (d) { o.customDepthMaterial = d; o.castShadow = true; } return o; });
  const pg = tri(); pg.setAttribute('sz', f(3, 1));
  const pt = new THREE.Points(pg, tm);
  pt.frustumCulled = false;
  E.city.add(still(pt));
  E.R.shadowMap.needsUpdate = true;
  draw(clock());
  [...out, pt].forEach(o => { E.city.remove(o); o.geometry.dispose(); });
}
// Builds the terrain and ground texture, then far blocks; resolves once the whole city is visible from afar and
// keeps adding chunks (nearest to the built-up core first) in the background. A newer build cancels an older one.
async function buildScene(C, zones, onStep) {
  disposeCity();
  const token = ++E.buildId, alive = () => token === E.buildId;
  E.built = false;
  const grp = new THREE.Group();
  grp.userData.city = C.meta.id;
  E.city = grp; E.C = C; E.chunks = new Map(); E.blocks = [];
  E.scene.add(grp);
  E.grid = buildDistGrid(C, zones);
  const [x0, z0, x1, z1] = C.bbox;
  E.U.rc.value.set((x0 + x1) / 2, (z0 + z1) / 2, Math.hypot(x1 - x0, z1 - z0) / 2);
  E.U.rise.value = 0;
  E.U.elev.value = C.meta.base || 0;
  const G = E.grid;
  E.distTex = new THREE.DataTexture(G.g, G.W, G.H, THREE.RedFormat, THREE.UnsignedByteType);
  E.distTex.unpackAlignment = 1;
  E.distTex.magFilter = E.distTex.minFilter = THREE.NearestFilter;
  E.distTex.needsUpdate = true;
  E.U.dist.value = E.distTex;
  E.U.db.value.set(G.x0, G.z0, 1 / (G.W * G.cs), 1 / (G.H * G.cs));
  const F = focusField(G, zones);
  E.focusTex = new THREE.DataTexture(F.px, F.w, F.h, THREE.RedFormat, THREE.UnsignedByteType);
  E.focusTex.unpackAlignment = 1;
  E.focusTex.magFilter = E.focusTex.minFilter = THREE.LinearFilter;
  E.focusTex.needsUpdate = true;
  E.U.foc.value = E.focusTex;
  E.U.fb.value.set(F.x0, F.z0, 1 / (F.w * F.cs), 1 / (F.h * F.cs));
  E.U.focus.value = 0.9;
  if (C.sat) {
    E.satTex = new THREE.Texture(C.sat.bmp);
    E.satTex.flipY = false; E.satTex.colorSpace = THREE.NoColorSpace; E.satTex.generateMipmaps = false;
    E.satTex.minFilter = THREE.LinearFilter; E.satTex.magFilter = THREE.LinearFilter;
    E.satTex.needsUpdate = true;
    E.U.sat.value = E.satTex;
    const w = C.sat.w * C.sat.cell;
    E.U.sb.value.set(-C.sat.half, -C.sat.half, 1 / w, 1 / w);
  }
  await yieldTask();
  if (!alive()) return;
  buildTerrain(C);
  await yieldTask();
  if (!alive()) return;
  const gr = await runSliced(groundSteps(C), alive);
  if (!gr.done) return;
  const Gd = (E.ground = gr.value);
  E.U.ground.value = Gd.tex;
  E.U.gb.value.set(Gd.bounds[0], Gd.bounds[1], 1 / (Gd.bounds[2] - Gd.bounds[0]), 1 / (Gd.bounds[3] - Gd.bounds[1]));
  onStep && onStep(0.15);
  const bl = [];
  zones.forEach(d => d.rings.forEach(r => bl.push({ p: r, c: 0, closed: true })));
  addMesh(ribbonGeo(bl, 80, 1.0), ribbonMat([7], [1.3], [COL.border], 16), 10, false);
  const ol = [];
  C.region.forEach(p => ol.push({ p: p[0], c: 0, closed: true }));
  if (ol.length) addMesh(ribbonGeo(ol, 80, 1.0), ribbonMat([10], [1.7], [COL.edge], 16), 10, false);
  const T = C.meta.tile, u = C.meta.u, NB = LOD.BLOCK;
  const bm = bldMat(), dm = bldDepthMat(), xm = boxMat(), xdm = boxDepthMat(), fm = flatMat(), tm = treeMat();
  warmShaders(bm, dm, xm, xdm, fm, tm);
  await yieldTask();
  if (!alive()) return;
  let sx = 0, sz = 0, sw = 0;
  zones.forEach(d => { const w = (d.m && d.m.nb) || 1; sx += d.cen[0] * w; sz += d.cen[1] * w; sw += w; });
  const focus = sw ? [sx / sw, sz / sw] : [(x0 + x1) / 2, (z0 + z1) / 2];
  let farDone;
  const farIn = new Promise(r => { farDone = r; });
  let nChunks = 0;
  const add = {
    block(B) {
      if (!alive()) return;
      const ox = B.bx * NB * T, oz = B.bz * NB * T;
      if (B.farPoly) B.far.poly = bldMesh(B.farPoly, bm, dm, ox, oz, u, true);
      if (B.farFlat) B.far.flat = flatMesh(B.farFlat, fm, true);
      B.box3 = box3(B.bb);
      B.cold = 0;
      E.blocks.push(B);
      onStep && onStep(0.15 + (0.5 * E.blocks.length) / Math.max(1, E.blocks.length + 4));
    },
    far() { farDone(); },
    chunk(ch, B) {
      if (!alive()) return;
      if (ch.polyR) ch.poly = bldMesh(ch.polyR, bm, dm, ch.tx * T, ch.tz * T, u, false);
      if (ch.boxR) ch.box = boxMesh(ch.boxR, xm, xdm);
      if (ch.flatR) ch.flat = flatMesh(ch.flatR, fm, false);
      ch.polyR = ch.boxR = ch.flatR = null;
      const parts = [ch.poly, ch.box, ch.flat].filter(Boolean);
      if (parts.length) {
        ch.bb = unionBB(parts.map(m => m.userData.bb)); ch.box3 = box3(ch.bb);
        ch.block = B; B.chunks.push(ch); E.chunks.set(ch.key, ch);
        if (E.manual) ch.up = true; else { B.cold++; E.queue.push(ch); pumpSoon(); }
      }
      if (B.left === 0) {
        if (B.chunks.length) { B.bb = unionBB(B.chunks.map(c => c.bb)); B.box3 = box3(B.bb); }
        B.ready = true;
      }
      if (++nChunks % 8 === 0) requestRender();
    }
  };
  const all = buildChunks(C, G, focus, alive, add).then(res => {
    if (!res || !alive()) return;
    E.built = true;
    fitShadow(true);
    requestRender();
  });
  await Promise.race([farIn, all]);
  if (!alive()) return;
  const tp = treePoints(C);
  if (tp.sz.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(tp.pos, 3));
    g.setAttribute('sz', new THREE.BufferAttribute(tp.sz, 1));
    const pts = new THREE.Points(g, tm);
    pts.renderOrder = 21; pts.frustumCulled = false;
    grp.add(still(pts));
    E.treePts = pts;
  }
  if (C.stops.length) {
    const sp = new Float32Array((C.stops.length / 2) * 3);
    for (let i = 0, j = 0; i < C.stops.length; i += 2, j += 3) { sp[j] = C.stops[i]; sp[j + 1] = hT(C.stops[i], C.stops[i + 1]) + 3; sp[j + 2] = C.stops[i + 1]; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    const pts = new THREE.Points(g, dotMat(COL.stop));
    pts.renderOrder = 22; pts.frustumCulled = false;
    grp.add(still(pts));
  }
  onStep && onStep(1);
  E.zones = zones;
  makeLabels(zones);
  requestRender();
}

// ---------------- level of detail, every frame ----------------
const _fr = new THREE.Frustum(), _pm = new THREE.Matrix4();
function applyLOD() {
  if (!E.chunks) return;
  const cam = E.cam, cp = cam.position, fov = (cam.fov * Math.PI) / 180, hPx = E.R.domElement.height || 1, K = E.K * (E.light ? E.kMove : 1);
  cam.updateMatrixWorld();
  _fr.setFromProjectionMatrix(_pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
  const sat = E.U.satOn.value > 0.5, drapeMpp = E.ground ? E.ground.texel / 2 : 0;
  let near = 0, far = 0, maxLv = 0;
  const cold = [];
  const hide = m => { if (m) m.visible = false; };
  for (const B of E.blocks) {
    const inB = _fr.intersectsBox(B.box3);
    const afar = inB && (!B.ready || E.K * mppAt(boxDist(cp.x, cp.y, cp.z, B.bb), fov, E.H * E.dprMax) >= LOD.FAR_THR);
    if (inB && !afar && B.cold > 0) cold.push(B);
    const farMode = afar || (inB && B.cold > 0);
    if (B.far.poly) {
      const m = B.far.poly, n = farMode ? prefixCount(m.userData.sz, K * mppAt(boxDist(cp.x, cp.y, cp.z, m.userData.bb), fov, hPx)) : 0;
      m.visible = n > 0;
      if (n) m.geometry.setDrawRange(0, m.userData.cum[n]);
    }
    if (B.far.flat) B.far.flat.visible = farMode;
    if (farMode) far++;
    for (const c of B.chunks) {
      if (!inB || farMode || !_fr.intersectsBox(c.box3)) { hide(c.poly); hide(c.box); hide(c.flat); continue; }
      near++;
      const mpp = mppAt(boxDist(cp.x, cp.y, cp.z, c.bb), fov, hPx), thr = K * mpp;
      // from high up a house's shadow is thinner than a pixel: only the relief casts one
      if (c.poly) c.poly.castShadow = mpp < 5;
      if (c.box) c.box.castShadow = mpp < 3;
      if (c.poly) { const ud = c.poly.userData, n = prefixCount(ud.sz, thr); c.poly.visible = n > 0; if (n) c.poly.geometry.setDrawRange(0, ud.cum[n]); }
      if (c.box) { const n = prefixCount(c.box.userData.sz, thr); c.box.visible = n > 0; c.box.geometry.instanceCount = n; }
      if (c.flat) { const L = flatLevel((mpp * hPx) / (E.H * E.dprMax), drapeMpp, sat), cnt = c.flat.userData.lv[L]; c.flat.visible = cnt > 0; if (cnt) c.flat.geometry.setDrawRange(0, cnt); if (L > maxLv) maxLv = L; }
    }
  }
  if (cold.length) wantBlocks(cold);
  const hFull = E.H * E.dprMax, Dd = switchDist(drapeMpp, fov, hFull), Dr = switchDist(Math.max(LOD.MINOR_MPP, drapeMpp), fov, hFull), fd = fadeRange(Dd), fq = fadeRange(Dr);
  E.U.gf.value.set(fd[0], fd[1], fq[0], fq[1]);
  E.lodStat = { near, far, maxLv };
}

// ---------------- palette (lens colours) ----------------
function setPalette(colors, alphas, animate = true) {
  const tgt = new Float32Array(PAL_N * 4);
  for (let i = 0; i < PAL_N; i++) {
    const c = i < colors.length ? hex2(colors[i]) : hex2(COL.plate), a = i < colors.length ? alphas[i] : 1;
    tgt[i * 4] = c[0]; tgt[i * 4 + 1] = c[1]; tgt[i * 4 + 2] = c[2]; tgt[i * 4 + 3] = a * 255;
  }
  const from = Float32Array.from(E.palData);
  if (!animate || reduceMotion() || !E.palInit) { E.palData.set(tgt); E.palTex.needsUpdate = true; E.palInit = true; requestRender(); return; }
  anim(450, t => { const k = easeIO(t); for (let i = 0; i < E.palData.length; i++) E.palData[i] = from[i] + (tgt[i] - from[i]) * k; E.palTex.needsUpdate = true; });
}
function setRamp(fn) {
  for (let i = 0; i < 256; i++) { const c = hex2(fn(i / 255)); E.rampData[i * 4] = c[0]; E.rampData[i * 4 + 1] = c[1]; E.rampData[i * 4 + 2] = c[2]; E.rampData[i * 4 + 3] = 255; }
  E.rampTex.needsUpdate = true;
}

// ---------------- selection outline ----------------
function setOutline(kind, i) {
  const key = kind === 'sel' ? 'selMesh' : 'hovMesh';
  if (E[key]) { E[key].geometry.dispose(); E[key].material.dispose(); if (E.city) E.city.remove(E[key]); E[key] = null; }
  if (i < 0 || !E.zones || !E.zones[i] || !E.city) { requestRender(); return; }
  const lines = E.zones[i].rings.map(r => ({ p: r, c: 0, closed: true }));
  E[key] = addMesh(ribbonGeo(lines, 80, 1.5), ribbonMat([kind === 'sel' ? 5 : 3], [kind === 'sel' ? 3 : 2], [kind === 'sel' ? COL.sel : COL.hov], 19), kind === 'sel' ? 13 : 12, false);
  requestRender();
}

// ---------------- animation & render loop ----------------
function anim(ms, fn, done) {
  const a = { t0: clock(), ms, fn, done };
  E.anims.push(a);
  requestRender();
  return a;
}
function tickAnims(now) {
  if (!E.anims.length) return false;
  E.anims = E.anims.filter(a => {
    const t = clamp((now - a.t0) / a.ms, 0, 1);
    a.fn(t);
    if (t >= 1) { a.done && a.done(); return false; }
    return true;
  });
  return true;
}
function requestRender() {
  E.dirty = true;
  if (!E.raf && E.R && !E.manual) E.raf = requestAnimationFrame(loop);
}
// test hook: advance a virtual clock and draw only the frames needed
function stepFrames(ms, n) {
  for (let k = 0; k < n; k++) {
    E.vt += ms;
    const moved = E.ctl.update(), an = tickAnims(E.vt);
    if (moved || an) E.lastMove = E.vt;
    if (moved || an || E.dirty) E.dirty = false;
    if (k === n - 1) draw(E.vt);
  }
  scheduleShadow();
  if (E.R.shadowMap.needsUpdate) draw(E.vt);
}
function loop(now) {
  // While a frame runs, requestRender() only marks it dirty and this function books the next frame. (Clearing
  // E.raf first let the controller's redraw requests from update() book a second loop, so loops doubled each frame.)
  E.raf = -1;
  let again = false;
  try {
    const moved = E.ctl.update(), an = tickAnims(now), turning = E.ctl.autoRotate, held = E.ctl.ptrs.size > 0;
    if (moved || an) E.lastMove = now;
    // the map moves under the fingers or flies: a lighter picture (see TIERS) until it has been still for a moment.
    // The slow turn of the idle tour keeps the full picture
    if (E.fly || (moved && !turning)) E.camT = now;
    const light = E.camT === now || now - E.camT < REST_MS || (E.light && held);
    if (light !== E.light) { E.light = light; setDpr(light ? E.dprMove : E.dprMax); E.dirty = true; }
    // on a phone that turn needs no more than 30 frames a second: less heat, a longer charge
    if (moved && turning && !E.fly && !held && E.tier !== 'high' && E.lastDraw && now - E.lastDraw < 30) again = true;
    else if (moved || an || E.dirty) {
      E.dirty = false;
      E.lastTick = 0;
      draw(now, moved || !!E.fly, turning && E.tier !== 'high');
      E.idle = 0;
      again = true;
    } else {
      // ticks with nothing to draw show how often the screen itself can refresh (slowFrame)
      if (E.lastTick) { E.tickT.push(now - E.lastTick); if (E.tickT.length > 16) E.tickT.shift(); }
      E.lastTick = now;
      again = E.idle++ < 4 || (light && !held);
    }
  } finally {
    E.raf = again ? requestAnimationFrame(loop) : 0;
  }
  if (!again) { E.frameT.length = 0; E.lastDraw = 0; E.lastTick = 0; onIdle(); }
}
// the gap between two draws, ms, from which the map counts as slow: under 36 frames a second. A phone that saves its
// battery refreshes the screen 30 times a second whatever is drawn, and a lighter picture would gain nothing there
const slowFrame = () => (E.tickT.length < 4 ? 45 : Math.max(28, 1.6 * pct(E.tickT, 0.25)));
function draw(now, moving, capped) {
  const cam = E.cam;
  followTerrain();
  const t = E.ctl.target, d = cam.position.distanceTo(t);
  cam.near = clamp(d * 0.02, 2, 1500);
  cam.far = d * 14 + 12000;
  cam.updateProjectionMatrix();
  const fn = d * 1.6, ff = d * 6.5 + 6000;
  E.scene.fog.near = fn; E.scene.fog.far = ff;
  // trees smaller than the shader draws are not sent through it at all
  if (E.treePts) E.treePts.visible = E.treesOn && d < 9 * E.U.pscale.value;
  E.U.fogN.value = fn; E.U.fogF.value = ff;
  E.U.tk.value = lerp(0.34, 0.8, clamp((d - 700) / 7000, 0, 1));
  E.U.tk2.value = lerp(0, 0.5, clamp((d - 1500) / 9000, 0, 1));
  applyLOD();
  E.R.render(E.scene, cam);
  placeLabels();
  // quality step-down: only frames of a moving map count, once the city is complete and has risen.
  // While a city loads, draws come whenever a batch of chunks lands: those gaps are build speed, not drawing cost.
  // Any gap here is a slow frame, however long: when the map comes to rest the loop stops and lastDraw is cleared.
  if (moving && E.built && !E.R.shadowMap.autoUpdate && E.lastDraw && !E.manual) {
    const T = E.frameT;
    T.push(now - E.lastDraw);
    if (T.length > 20) T.shift();
    // twenty frames decide, or fewer when they are so slow that they already took most of a second
    if ((T.length === 20 || (T.length > 4 && T.reduce((s, x) => s + x, 0) > 700)) && pct(T, 0.5) > (capped ? 60 : slowFrame())) { stepDownTier(); T.length = 0; }
  }
  E.lastDraw = now;
}
function onIdle() { scheduleShadow(); }
// refit the static shadow map once the view has rested for 250 ms
function scheduleShadow() {
  if (E.tier === 'min') return;
  // on a phone the shadows wait longer, and never start while a finger is down: the next pinch should not run into them
  const wait = E.ctl.ptrs.size && !E.manual ? 300 : (E.tier === 'high' || E.manual ? 250 : 600) - (clock() - E.lastMove);
  if (wait <= 0) { fitShadow(false); return; }
  if (E.manual) return;
  clearTimeout(E.shT);
  E.shT = setTimeout(scheduleShadow, wait + 5);
}
// where the camera may look: the target stays over the city; with the sheet half-way up on a phone it is the middle of
// the strip above the sheet that stays over the city
function lookLimit(s) {
  const [x0, z0, x1, z1] = E.C.bbox, m = 800, sh = isPhone() && S.sheet === 'half' ? viewShift(s.d, s.p, s.a) : { x: 0, z: 0 };
  return [clamp(s.x - sh.x, x0 - m, x1 + m) + sh.x, clamp(s.z - sh.z, z0 - m, z1 + m) + sh.z];
}
// keep the orbit target on the ground and the camera above it
function followTerrain() {
  if (!E.C) return;
  const t = E.ctl.target, cp = E.cam.position;
  // a flight starts and ends within the limits of its own
  if (!E.fly) {
    const [cx, cz] = lookLimit(camState());
    if (Math.abs(cx - t.x) > 0.01 || Math.abs(cz - t.z) > 0.01) { cp.x += cx - t.x; cp.z += cz - t.z; t.x = cx; t.z = cz; }
  }
  const gy = hT(t.x, t.z);
  if (Math.abs(gy - t.y) > 0.01) { const dy = gy - t.y; t.y += dy; cp.y += dy; }
  const gc = hT(cp.x, cp.z) + GEST.CAM_MIN;
  if (cp.y < gc) cp.y = gc;
}

// static shadow map, refitted to the view when the camera rests
function fitShadow(force) {
  if (!E.sun || !E.C) return;
  // an upright phone sees a narrow strip of ground: a smaller square over it makes the same shadow map sharper
  const t = E.ctl.target, d = E.cam.position.distanceTo(t), R = clamp(d * (E.cam.aspect < 0.8 ? 0.62 : 0.9), 300, 30000), cs = camState();
  if (E.tier === 'min') return;
  // the map holds only the chunks that were in view when it was drawn, so a turn or tilt of 30° needs a new one
  const turned = E.sf ? Math.abs(Math.atan2(Math.sin(cs.a - E.sf.a), Math.cos(cs.a - E.sf.a))) : 0, tilted = E.sf ? Math.abs(cs.p - E.sf.p) : 0;
  if (!force && E.sf && Math.abs(R - E.sf.R) / R < 0.25 && Math.hypot(t.x - E.sf.x, t.z - E.sf.z) < R * 0.25 && turned < Math.PI / 6 && tilted < Math.PI / 6) return;
  E.stat.shadow++;
  E.sf = { R, x: t.x, z: t.z, a: cs.a, p: cs.p };
  const s = E.sun, c = s.shadow.camera, L0 = 12000;
  s.target.position.set(t.x, t.y, t.z);
  s.position.set(t.x + SUN.x * L0, t.y + SUN.y * L0, t.z + SUN.z * L0);
  c.left = -R; c.right = R; c.top = R; c.bottom = -R; c.near = 100; c.far = L0 * 2.2;
  c.updateProjectionMatrix();
  s.target.updateMatrixWorld(); s.updateMatrixWorld();
  E.R.shadowMap.needsUpdate = true;
  requestRender();
}

// ---------------- camera ----------------
function camState() {
  const t = E.ctl.target, o = E.cam.position.clone().sub(t), d = o.length();
  return { x: t.x, z: t.z, d, p: Math.acos(clamp(o.y / d, -1, 1)), a: Math.atan2(o.x, o.z) };
}
function setCam(s) {
  const t = E.ctl.target, gy = hT(s.x, s.z);
  t.set(s.x, gy, s.z);
  E.cam.position.set(s.x + s.d * Math.sin(s.p) * Math.sin(s.a), gy + s.d * Math.cos(s.p), s.z + s.d * Math.sin(s.p) * Math.cos(s.a));
  E.cam.lookAt(t);
}
function cancelFly() { if (E.fly) { E.anims = E.anims.filter(a => a !== E.fly); E.fly = null; } }
function flyTo(to, ms = 1300) {
  cancelFly();
  E.view = '';
  const from = camState();
  let da = to.a - from.a;
  while (da > Math.PI) da -= 2 * Math.PI;
  while (da < -Math.PI) da += 2 * Math.PI;
  if (reduceMotion()) ms = 1;
  E.fly = anim(ms, t => {
    const k = easeIO(t);
    setCam({ x: lerp(from.x, to.x, k), z: lerp(from.z, to.z, k), d: Math.exp(lerp(Math.log(from.d), Math.log(to.d), k)), p: lerp(from.p, to.p, k), a: from.a + da * k });
  }, () => { E.fly = null; fitShadow(true); });
}
function fitDist(w, h, p) {
  const fov = (E.cam.fov * Math.PI) / 180, asp = E.cam.aspect, off = panelOffset();
  const effW = Math.max(200, E.W - off.l - off.r) / E.W, effH = Math.max(200, E.H - off.t - off.b) / E.H;
  const dh = (h * (0.55 + 0.45 * Math.cos(p))) / (2 * Math.tan(fov / 2) * effH);
  const dw = w / (2 * Math.tan(fov / 2) * asp * effW);
  return Math.max(dh, dw) * 1.08;
}
// how far the camera's target must lie from a place for that place to stand in the middle of the clear part of the map:
// the ray through that part's middle meets the ground sy metres beyond the target
function viewShift(d, p, a) {
  const off = panelOffset(), k = Math.tan((E.cam.fov * Math.PI) / 360), th = Math.atan(((off.b - off.t) / E.H) * k), q = Math.min(p + th, 1.45);
  const sy = d * (Math.cos(p) * Math.tan(q) - Math.sin(p)), far = (d * Math.cos(p) * Math.cos(th)) / Math.cos(q), sx = ((off.l - off.r) / E.H) * far * k;
  return { x: -sx * Math.cos(a) + sy * Math.sin(a), z: sx * Math.sin(a) + sy * Math.cos(a) };
}
// the usual view of a city, on every screen: all of it inside the map area the bars and the card leave clear, north up
function homeView(ms = 1400) {
  if (!E.C) return;
  const [x0, z0, x1, z1] = E.C.region.length ? ringsBBox(E.C.region.map(p => p[0])) : E.C.bbox;
  // a low strip of map above a raised sheet: a more slanting look makes the city lower
  const off = panelOffset(), low = isPhone() && E.H - off.t - off.b < 0.4 * E.H, p = low ? 0.99 : isPhone() ? 0.8 : 0.9, a = 0;
  const d = clamp(fitDist(x1 - x0, z1 - z0, p), 1200, GEST.D_MAX), sh = viewShift(d, p, a);
  flyTo({ x: (x0 + x1) / 2 + sh.x, z: (z0 + z1) / 2 + sh.z, d, p, a }, ms);
  E.view = 'home'; E.viewKey = marginKey();
}
// The app framed the city or a district itself and nobody has moved the map since: when the part of the screen left
// clear changes (the sheet comes up, the chat or the wide ranking opens, the phone is turned), the view is framed again
const marginKey = () => { const o = panelOffset(); return [o.l, o.r, o.t, o.b, E.W, E.H]; };
function reframe() {
  if (!E.ok || !E.C || !E.T || (isPhone() && S.sheet === 'full')) return;
  if (!E.view) {
    // a view someone chose stays; only where the limits have moved does it glide back inside them
    const s = camState(), [x, z] = lookLimit(s);
    if (!E.fly && Math.hypot(x - s.x, z - s.z) > s.d * 0.002) flyTo({ ...s, x, z }, 380);
    return;
  }
  // a legend that takes one line more is no reason to move the map
  const k = E.viewKey, off = marginKey().map((v, i) => Math.abs(v - k[i]));
  if (Math.max(...off) < 48) return;
  const ms = off[4] || off[5] ? 1 : 480;
  if (E.view === 'home') homeView(ms); else if (S.sel >= 0) flyDistrict(S.sel, ms);
}
// once per change and before the next frame, however many margins change together
let REFQ = false;
function reframeSoon() { if (REFQ) return; REFQ = true; queueMicrotask(() => { REFQ = false; reframe(); }); }
// centre of the built-up core: district centroids weighted by their number of buildings
function coreCenter() {
  let sx = 0, sz = 0, sw = 0;
  (E.zones || []).forEach(d => { const w = (d.m && d.m.nb) || 1; sx += d.cen[0] * w; sz += d.cen[1] * w; sw += w; });
  return sw ? [sx / sw, sz / sw] : [0, 0];
}
function flyDistrict(i, ms = 1200) {
  if (!E.zones || !E.zones[i]) return;
  const [x0, z0, x1, z1] = ringsBBox(E.zones[i].rings), cs = camState();
  const p = Math.min(cs.p, 0.95), d = clamp(fitDist(x1 - x0, z1 - z0, p), 700, 40000), sh = viewShift(d, p, cs.a);
  flyTo({ x: (x0 + x1) / 2 + sh.x, z: (z0 + z1) / 2 + sh.z, d, p, a: cs.a }, ms);
  E.view = 'zone'; E.viewKey = marginKey();
}
function orbit(on) {
  if (!E.ctl) return false;
  if (on) E.view = '';
  E.ctl.autoRotate = on;
  E.ctl.autoRotateSpeed = isPhone() ? 0.9 : 0.6;
  requestRender();
  return on;
}
function zoomBy(k) { const s = camState(); flyTo({ ...s, d: clamp(s.d * k, E.ctl.minDistance, E.ctl.maxDistance) }, 450); }
const TILT_FLAT = 0.35; // radians from straight down: less than this counts as seen from above
function tiltToggle() { const s = camState(); flyTo({ ...s, p: s.p > TILT_FLAT ? 0.02 : 0.9 }, 700); }
function riseIn(ms = 2300) {
  // shadows grow with the buildings: in every frame on a computer, in every eighth on a phone
  const each = E.tier === 'high', sm = E.R.shadowMap;
  sm.autoUpdate = each;
  fitShadow(true);
  const from = E.U.rise.value;
  let n = 0;
  anim(reduceMotion() ? 1 : ms, t => { E.U.rise.value = lerp(from, 1, easeOut(t)); if (!each && ++n % 8 === 0) sm.needsUpdate = true; }, () => { sm.autoUpdate = false; fitShadow(true); });
}
function sinkOut(ms = 450) {
  return new Promise(res => {
    if (!E.city || reduceMotion()) { res(); return; }
    E.R.shadowMap.autoUpdate = E.tier === 'high';
    const from = E.U.rise.value;
    anim(ms, t => { E.U.rise.value = from * (1 - easeIO(t)); }, () => { E.R.shadowMap.autoUpdate = false; res(); });
  });
}

// ---------------- picking (ray marched against the terrain) ----------------
function groundAt(cx, cy) {
  E.cam.updateMatrixWorld();
  const r = E.R.domElement.getBoundingClientRect();
  const v = new THREE.Vector3(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1, 0.5).unproject(E.cam);
  const o = E.cam.position, dir = v.sub(o).normalize();
  const tMax = o.distanceTo(E.ctl.target) * 5 + 5000;
  let step = Math.max(8, tMax / 300), tPrev = 0;
  for (let t = step; t < tMax; t += step) {
    const x = o.x + dir.x * t, y = o.y + dir.y * t, z = o.z + dir.z * t;
    if (y <= hT(x, z)) {
      let a = tPrev, b = t;
      for (let k = 0; k < 14; k++) { const m = (a + b) / 2; if (o.y + dir.y * m <= hT(o.x + dir.x * m, o.z + dir.z * m)) b = m; else a = m; }
      return [o.x + dir.x * b, o.z + dir.z * b];
    }
    tPrev = t;
    step *= 1.01;
  }
  return null;
}
function pickAt(cx, cy) {
  if (!E.grid) return { i: -1, g: null };
  const g = groundAt(cx, cy);
  if (!g) return { i: -1, g: null };
  const i = E.grid.at(g[0], g[1]);
  return { i: i >= 250 ? -1 : i, g };
}
function districtAtScreen(cx, cy) { return pickAt(cx, cy).i; }
function bindPointer(el) {
  // taps, drags and zoom live in MapCtl; here only the mouse hover read-out
  let hoverQ = null;
  el.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse' || e.buttons) { if (E.hoverD >= 0) { E.hoverD = -1; onMapHover(-1); } return; }
    hoverQ = e;
    if (E.hq) return;
    E.hq = requestAnimationFrame(() => {
      E.hq = 0;
      const p = pickAt(hoverQ.clientX, hoverQ.clientY), i = p.i;
      if (i !== E.hoverD || ((S.lens === 'lst' || S.lens === 'green') && i >= 0)) { E.hoverD = i; onMapHover(i, hoverQ.clientX, hoverQ.clientY, p.g); }
      else if (i >= 0) moveTip(hoverQ.clientX, hoverQ.clientY);
    });
  });
  el.addEventListener('pointerleave', () => { if (E.hoverD >= 0) { E.hoverD = -1; onMapHover(-1); } });
}

// ---------------- labels ----------------
// places a district's label may take: its centre, then points spread over its inside, nearest to the centre first, so a
// label that has to give way to another still stands on its own district
function labelSpots(d, i) {
  const [x0, z0, x1, z1] = ringsBBox(d.rings), n = 11, sx = (x1 - x0) / n, sz = (z1 - z0) / n, inside = (x, z) => E.grid.at(x, z) === i, out = [];
  for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
    const x = x0 + (a + 0.5) * sx, z = z0 + (b + 0.5) * sz;
    if (inside(x, z) && inside(x - sx / 2, z) && inside(x + sx / 2, z) && inside(x, z - sz / 2) && inside(x, z + sz / 2)) out.push([x, z]);
  }
  // each next place is the one farthest from those already taken
  const took = [d.cen], far = out.map(p => Math.hypot(p[0] - d.cen[0], p[1] - d.cen[1]));
  while (took.length < 18 && out.length) {
    const j = far.indexOf(Math.max(...far));
    if (far[j] < 1) break;
    const p = out[j];
    took.push(p);
    out.forEach((q, k) => { far[k] = Math.min(far[k], Math.hypot(q[0] - p[0], q[1] - p[1])); });
  }
  const from = p => Math.hypot(p[0] - d.cen[0], p[1] - d.cen[1]);
  return took.sort((p, q) => from(p) - from(q)).map(p => [p[0], hT(p[0], p[1]) + 30, p[1]]);
}
function makeLabels(zones) {
  const host = $('#labels');
  host.innerHTML = '';
  E.labels = zones.map((d, i) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'lb';
    el.dataset.act = 'pick:' + i;
    host.appendChild(el);
    return { el, i, spots: labelSpots(d, i), at: 0, w: 0, h: 0, sw: 0 };
  });
  fillLabels();
}
function fillLabels() {
  if (!CITY) return;
  E.labels.forEach(l => {
    const d = CITY.ds[l.i];
    if (!d) return;
    // an address plate: the name, then the value where the house number stands, on the district's own colour on the map
    // (deepened when white digits are needed, so the value always reads at 4.5:1)
    const bg = lensHex(S.lens, d), light = contrast(bg, INK) >= 4.5, chip = light ? bg : inkFor(bg, '#FFFFFF', 4.5);
    l.el.innerHTML = `<b>${esc(dl(d))}</b><i style="background:${chip};color:${light ? INK : '#FFFFFF'}">${esc(S.lens === 'idx' ? nf(d.idx, 0) : sv(S.lens, d[S.lens]))}</i>`;
    l.el.classList.toggle('on', S.sel === l.i);
    l.el.setAttribute('aria-label', `${dn(d)}: ${lensFmt(S.lens, lensVal(S.lens, d))}`);
    l.w = 0; l.at = 0;
  });
  requestRender();
}
const _v = new THREE.Vector3();
function placeLabels() {
  // compass needle follows the map's rotation (north is −z)
  const cs = camState(), a = Math.round((cs.a * 180) / Math.PI);
  if (a !== E.northA) { E.northA = a; const n = $('#bNorth .nn'); if (n) n.style.transform = `rotate(${a}deg)`; }
  // the tilt button names the view it switches to
  const flat = cs.p <= TILT_FLAT, tl = flat ? L('Наклонить карту', 'Tilt the map', 'Картаны еңкейту') : L('Вид сверху', 'View from above', 'Жоғарыдан қарау');
  if (tl !== E.tiltL) { E.tiltL = tl; const b = $('#bTilt'); if (b) { b.textContent = flat ? '3D' : '2D'; b.setAttribute('aria-label', tl); b.title = tl; } }
  if (!E.labels.length || !CITY) return;
  const placed = [], W = E.W, H = E.H, off = panelOffset();
  const order = E.labels.slice().sort((a, b) => (b.i === S.sel) - (a.i === S.sel) || (CITY.ds[b.i] ? CITY.ds[b.i].area : 0) - (CITY.ds[a.i] ? CITY.ds[a.i].area : 0));
  const show = E.U.rise.value > 0.6;
  // the box of a label at one of its places, or null where it would leave the clear map or touch another label
  const fits = (l, q, w) => {
    _v.set(q[0], q[1], q[2]).project(E.cam);
    if (_v.z >= 1 || _v.z <= -1) return null;
    const x = (_v.x * 0.5 + 0.5) * W, y = (-_v.y * 0.5 + 0.5) * H, r = [x - w / 2, y - l.h / 2, x + w / 2, y + l.h / 2];
    if (r[0] < off.l + 4 || r[2] > W - 8 || r[1] < 8 || r[3] > H - off.b - 4) return null;
    // the toolbar and the map buttons stand in the right-hand corners only
    if (off.r > 0 && r[2] > W - off.r - 4 && r[3] > H - 330) return null;
    if (r[1] < off.t + 4 && r[2] > off.tl - 8) return null;
    for (const p of placed) if (r[0] < p[2] + 6 && r[2] > p[0] - 6 && r[1] < p[3] + 4 && r[3] > p[1] - 4) return null;
    return r;
  };
  // the place it already has first, so a label does not hop about while the map moves
  const seat = (l, w) => {
    let r = fits(l, l.spots[l.at], w);
    for (let k = 0; !r && k < l.spots.length; k++) if (k !== l.at && (r = fits(l, l.spots[k], w))) l.at = k;
    return r;
  };
  for (const l of order) {
    if (!l.w) { l.el.classList.remove('num'); l.w = l.el.offsetWidth || 90; l.h = l.el.offsetHeight || 28; l.sw = (l.el.lastElementChild || l.el).offsetWidth || 32; l.num = false; }
    // the whole plate; where there is no room for it, the number alone still stands on its district
    let r = show ? seat(l, l.w) : null;
    const num = show && !r && !!(r = seat(l, l.sw));
    if (num !== l.num) { l.num = num; l.el.classList.toggle('num', num); }
    if (r) { placed.push(r); l.el.style.transform = `translate(${Math.round(r[0])}px,${Math.round(r[1])}px)`; }
    l.el.classList.toggle('hid', !r);
  }
}

// ---------------- lens application ----------------
function apply3D() {
  if (!E.ok || !CITY || !E.zones) return;
  const k = S.lens;
  const cols = CITY.ds.map(d => lensHex(k, d));
  const al = CITY.ds.map((d, i) => (S.sel < 0 || S.sel === i ? 1 : 0));
  setPalette(cols, al);
  const sat = (k === 'lst' || k === 'green') && !!(E.C && E.C.sat);
  E.U.satOn.value = sat ? 1 : 0;
  E.U.satCh.value = k === 'green' ? 1 : 0;
  if (sat) setRamp(satRampFn(k));
  E.U.greenOn.value = sat ? 0 : 1;
  E.treesOn = !sat;
  E.U.dim.value = S.sel >= 0 ? 1 : 0;
  E.U.stopOn.value = k === 'transit' ? 1 : 0;
  setOutline('sel', S.sel);
  fillLabels();
  requestRender();
}
// encoded satellite value (0..1) → colour; heat is centred on the city mean
function satRampFn(k) {
  const s = E.C.sat;
  if (k === 'green') return v => { const ndvi = -0.2 + ((v * 255 - 1) / 254) * 1.1; return ramp(RAMP.green, clamp((ndvi - 0.08) / 0.62, 0, 1)); };
  const mean = CITY.lstMean != null ? CITY.lstMean : s.mean, A = CITY.lstSpan || 6;
  return v => { const t = s.lst[0] + ((v * 255 - 1) / 254) * (s.lst[1] - s.lst[0]); return ramp(RAMP.lst, clamp(0.5 + (t - mean) / (2 * A), 0, 1)); };
}

function snapshotPNG() {
  if (!E.ok) return null;
  E.R.render(E.scene, E.cam);
  return E.R.domElement.toDataURL('image/png');
}
