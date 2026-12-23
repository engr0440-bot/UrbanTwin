// ============ engine: white architectural model of the real city on real terrain (three.js) ============
// Performance: no post-processing; a frame is drawn only while something moves; static shadow map refitted
// when the camera rests; compact vertex formats; small buildings drawn as GPU instances.
const E = { ok: false, dirty: true, raf: 0, idle: 0, anims: [], labels: [], hoverD: -1, frameT: [], dprMax: 2, dpr: 1, manual: !!window.__UT_MANUAL, vt: 0,
  chunks: null, blocks: [], buildId: 0, built: false, tier: 'high', K: 1.2, lastMove: 0, stat: { shadow: 0 }, lodStat: { near: 0, far: 0, maxLv: 0 } };
const clock = () => (E.manual ? E.vt : performance.now());
const COL = {
  bg: '#EEF0EC', base: '#E4E6E1', plate: '#EDEEE9', road: '#FFFFFF', rail: '#A9AFB3', water: '#B6CFDE', river: '#AFC9DA',
  park: '#CFE0C1', wood: '#BAD2A7', grass: '#DCE6CF', bld: '#FFFFFF', border: '#8C969D', edge: '#59646C', sel: '#0A7DB8', hov: '#2C3A44',
  tree1: '#7CAB70', tree2: '#CCE2BC', stop: '#2B57A3', cont: '#A4ACA5'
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
  R.shadowMap.enabled = true;
  R.shadowMap.type = THREE.PCFSoftShadowMap;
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
  scene.add(new THREE.HemisphereLight('#F3F6FA', '#D6D1C7', 1.0));
  const sun = new THREE.DirectionalLight('#FFF3E4', 2.65);
  sun.castShadow = true;
  sun.shadow.intensity = 0.62;   // open shade, not black: the plan stays readable under the houses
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
    pxk: { value: 0.001 }, pscale: { value: 600 }, stopOn: { value: 0 },
    fogC: { value: new THREE.Color(COL.bg) }, fogN: { value: 20000 }, fogF: { value: 90000 },
    greenOn: { value: 1 }, ground: { value: blank }, gb: { value: new THREE.Vector4(0, 0, 1, 1) }, gf: { value: new THREE.Vector4(1e9, 1e9, 1e9, 1e9) },
    tk2: { value: 0 }, foc: { value: blank }, fb: { value: new THREE.Vector4(0, 0, 1, 1) }, focus: { value: 0 }
  };

  const ctl = new MapCtl(cam, R.domElement);
  ctl.onTap = (x, y) => { const p = pickAt(x, y); onMapClick(p.i, p.g); };
  ctl.addEventListener('start', () => { E.user = true; E.off = panelOffset(); cancelFly(); if (ctl.autoRotate) { ctl.autoRotate = false; const b = $('#bOrbit'); if (b) b.setAttribute('aria-pressed', 'false'); } requestRender(); });
  ctl.addEventListener('change', requestRender);
  E.ctl = ctl;

  E.host = host;
  // phones (also when turned sideways) start at the middle tier
  const touchSmall = (() => { try { return matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600; } catch (e) { return false; } })();
  setTier(isPhone() || touchSmall ? 'mid' : 'high');
  new ResizeObserver(resize).observe(host);
  resize();
  bindPointer(R.domElement);
  R.domElement.addEventListener('webglcontextlost', ev => { ev.preventDefault(); onLost(); });
  R.domElement.addEventListener('webglcontextrestored', onRestored);
  E.ok = true;
  requestRender();
  return true;
}

// quality tiers: pixel ratio cap, shadow map size (0 = no shadows); K (pixels a building must span) comes from LOD.K
const TIERS = { high: { dpr: 2, shadow: 4096 }, mid: { dpr: 1.5, shadow: 2048 }, low: { dpr: 1.25, shadow: 0 } };
function setTier(name) {
  const t = TIERS[name], R = E.R, size = Math.min(t.shadow, R.capabilities.maxTextureSize);
  E.tier = name; E.K = LOD.K[name];
  E.dprMax = Math.min(window.devicePixelRatio || 1, t.dpr); E.dpr = E.dprMax;
  R.setPixelRatio(E.dpr);
  shadowsOn(size > 0);
  if (size > 0 && E.sun.shadow.mapSize.x !== size) { E.sun.shadow.mapSize.set(size, size); if (E.sun.shadow.map) { E.sun.shadow.map.dispose(); E.sun.shadow.map = null; } }
  R.shadowMap.needsUpdate = true;
  if (E.cam) resize();
}
// One step lighter. Turning shadows off needs new shaders for the whole city: they are built first, with the last picture
// still on the screen, and only then the canvas changes (setPixelRatio clears it).
function stepDownTier() {
  if (E.tier === 'low') { if (E.dpr > 1) { E.dpr = 1; E.R.setPixelRatio(1); resize(); } return; }
  const next = E.tier === 'high' ? 'mid' : 'low', off = !TIERS[next].shadow && E.R.shadowMap.enabled;
  if (!off) { setTier(next); return; }
  E.tier = next;
  shadowsOn(false);
  const h = E.hold = { next, ready: false }, done = () => { h.ready = true; requestRender(); };
  buildShaders().then(done, done);
  setTimeout(done, 3000);
}
function shadowsOn(on) {
  const R = E.R, was = R.shadowMap.enabled;
  R.shadowMap.enabled = on; E.sun.castShadow = on;
  if (was !== on) E.scene.traverse(o => { if (o.material) [].concat(o.material).forEach(m => { m.needsUpdate = true; }); });
}
// Shaders are built at their first use, and that stops the picture. The app builds them ahead instead, off the main
// thread where the browser can: one mesh per material is enough.
function buildShaders(meshes) {
  const seen = new Set(), list = [];
  if (!meshes) E.scene.traverse(o => { if (o.material && !seen.has(o.material)) { seen.add(o.material); list.push(o); } });
  return Promise.all((meshes || list).map(o => E.R.compileAsync(o, E.cam, E.scene)));
}
// The detailed buildings and their shadows are first needed in the middle of a zoom: build their shaders while the city
// loads, on empty stand-ins. The shadow pass draws into a texture, without fog, with the sides swapped.
function warmCity(mats, depthMats) {
  const geo = new THREE.BufferGeometry(), R = E.R, fog = E.scene.fog;
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3));
  const stand = m => { const o = new THREE.Mesh(geo, m); o.receiveShadow = true; return o; };
  buildShaders(mats.map(stand)).catch(() => { /* built at first use then */ });
  if (!R.shadowMap.enabled) return;
  const rt = new THREE.WebGLRenderTarget(1, 1);
  depthMats.forEach((m, i) => { m.side = mats[i].side === THREE.FrontSide ? THREE.BackSide : mats[i].side; });
  E.scene.fog = null; R.setRenderTarget(rt);
  buildShaders(depthMats.map(stand)).catch(() => { /* built at first use then */ });
  R.setRenderTarget(null); E.scene.fog = fog;
  rt.dispose();
}
// The browser took the 3D context away (iPhones do it when memory is short). It usually gives it back at once: three.js
// uploads everything again, the shadows are redrawn here, and the map is one step lighter if this happened in use.
function onLost() {
  E.lostSeen = !document.hidden;
  clearTimeout(E.lostT);
  E.lostT = setTimeout(() => {
    if (document.hidden) return;
    E.lostDlg = true;
    dialog(L('3D-карта остановилась', 'The 3D map has stopped', '3D карта тоқтап қалды'), `<p>${L('Браузер отключил 3D, чтобы освободить память. Обновите страницу, город и слой останутся те же.', 'The browser turned 3D off to free memory. Reload the page: the city and the layer stay the same.', 'Браузер жадты босату үшін 3D-ні өшірді. Бетті жаңартыңыз: қала мен қабат сол күйінде қалады.')}</p><div class="dact"><button type="button" class="btn pri" data-act="reload">${L('Обновить страницу', 'Reload the page', 'Бетті жаңарту')}</button></div>`);
  }, 4000);
}
function onRestored() {
  clearTimeout(E.lostT);
  if (E.lostDlg) { E.lostDlg = false; closeDialog(); }
  if (E.lostSeen) stepDownTier();
  E.sf = null;
  fitShadow(true);
  requestRender();
}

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
  const idx = new Uint32Array((n - 1) * (n - 1) * 6);
  let q = 0;
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
    const A = j * n + i, B = A + 1, Cc = A + n + 1, Dd = A + n;
    idx[q++] = A; idx[q++] = Cc; idx[q++] = B;
    idx[q++] = A; idx[q++] = Dd; idx[q++] = Cc;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, terrainMat());
  m.receiveShadow = true; m.castShadow = !!(D && D.max > 150);
  m.renderOrder = 0;
  E.city.add(m);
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
  E.city.add(new THREE.Mesh(ag, am));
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
  diffuseColor.rgb *= mix(0.7, 1.0, smoothstep(0.0, 7.0, vY));
  // floors: a hairline every 3 m on the walls, drawn only when the wall is near enough to show them
  float fl = vY / 3.0, fw = fwidth(fl);
  if (fw < 0.4 && fl > 0.5) { vec3 wn = normalize(cross(dFdx(vWb), dFdy(vWb)));
    float ln = 1.0 - smoothstep(0.4, 1.4, abs(fract(fl + 0.5) - 0.5) / max(fw, 1e-4));
    diffuseColor.rgb *= 1.0 - 0.17 * ln * (1.0 - smoothstep(0.2, 0.4, abs(wn.y))) * (1.0 - smoothstep(0.15, 0.4, fw)); } }`;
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
function treeMat() {
  return new THREE.ShaderMaterial({
    uniforms: { uS: E.U.pscale, uRise: E.U.rise, uC1: { value: new THREE.Color(COL.tree1) }, uC2: { value: new THREE.Color(COL.tree2) }, fogC: E.U.fogC, fogN: E.U.fogN, fogF: E.U.fogF },
    vertexShader: `attribute float sz; uniform float uS; uniform float uRise; varying float vF; varying float vK;
void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; float s = sz * uS / max(1.0, -mv.z);
gl_PointSize = s < 2.2 ? 0.0 : clamp(s, 2.2, 90.0) * smoothstep(0.35, 0.9, uRise); vF = -mv.z; vK = fract(position.x * 0.137 + position.z * 0.071); }`,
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
    uniforms: { uS: E.U.pscale, uOn: E.U.stopOn, uC: { value: new THREE.Color(color) } },
    vertexShader: `uniform float uS; uniform float uOn; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(16.0 * uS / max(1.0, -mv.z), 3.5, 15.0) * uOn; }`,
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
  return m;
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
  return m;
}
function boxMesh(r, mat, dmat) {
  const m = new THREE.Mesh(r.geo, mat);
  m.castShadow = true; m.receiveShadow = true; m.customDepthMaterial = dmat;
  m.renderOrder = 20; m.frustumCulled = false; m.visible = false;
  m.userData = { sz: r.sz, bb: r.bb, n: r.geo.instanceCount };
  E.city.add(m);
  return m;
}
function flatMesh(r, mat, far) {
  const m = new THREE.Mesh(r.geo, mat);
  m.renderOrder = 5; m.receiveShadow = !far; m.frustumCulled = false; m.visible = false;
  m.userData = { lv: r.lv, n: r.n, bb: r.bb, src: r };
  E.city.add(m);
  return m;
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
  const bm = bldMat(), dm = bldDepthMat(), xm = boxMat(), xdm = boxDepthMat(), fm = flatMat();
  warmCity([bm, xm, fm], [dm, xdm]);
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
    const pts = new THREE.Points(g, treeMat());
    pts.renderOrder = 21; pts.frustumCulled = false;
    grp.add(pts);
    E.treePts = pts;
  }
  if (C.stops.length) {
    const sp = new Float32Array((C.stops.length / 2) * 3);
    for (let i = 0, j = 0; i < C.stops.length; i += 2, j += 3) { sp[j] = C.stops[i]; sp[j + 1] = hT(C.stops[i], C.stops[i + 1]) + 3; sp[j + 2] = C.stops[i + 1]; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    const pts = new THREE.Points(g, dotMat(COL.stop));
    pts.renderOrder = 22; pts.frustumCulled = false;
    grp.add(pts);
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
  const cam = E.cam, cp = cam.position, fov = (cam.fov * Math.PI) / 180, hPx = E.R.domElement.height || 1, K = E.K;
  cam.updateMatrixWorld();
  _fr.setFromProjectionMatrix(_pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
  const sat = E.U.satOn.value > 0.5, drapeMpp = E.ground ? E.ground.texel / 2 : 0;
  let near = 0, far = 0, maxLv = 0;
  const hide = m => { if (m) m.visible = false; };
  for (const B of E.blocks) {
    const inB = _fr.intersectsBox(B.box3);
    const farMode = inB && (!B.ready || K * mppAt(boxDist(cp.x, cp.y, cp.z, B.bb), fov, hPx) >= LOD.FAR_THR);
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
      if (c.poly) { const ud = c.poly.userData, n = prefixCount(ud.sz, thr); c.poly.visible = n > 0; if (n) c.poly.geometry.setDrawRange(0, ud.cum[n]); }
      if (c.box) { const n = prefixCount(c.box.userData.sz, thr); c.box.visible = n > 0; c.box.geometry.instanceCount = n; }
      if (c.flat) { const L = flatLevel(mpp, drapeMpp, sat), cnt = c.flat.userData.lv[L]; c.flat.visible = cnt > 0; if (cnt) c.flat.geometry.setDrawRange(0, cnt); if (L > maxLv) maxLv = L; }
    }
  }
  const Dd = switchDist(drapeMpp, fov, hPx), Dr = switchDist(Math.max(LOD.MINOR_MPP, drapeMpp), fov, hPx), fd = fadeRange(Dd), fq = fadeRange(Dr);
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
// A callback may start other animations or stop them, so each step works on the list as it stands at that moment.
function tickAnims(now) {
  if (!E.anims.length) return false;
  for (const a of [...E.anims]) {
    if (!E.anims.includes(a)) continue;   // stopped by one before it
    const t = clamp((now - a.t0) / a.ms, 0, 1);
    a.fn(t);
    if (t < 1 || !E.anims.includes(a)) continue;
    E.anims = E.anims.filter(x => x !== a);
    if (a.done) a.done();
  }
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
    const moved = E.ctl.update();
    const an = tickAnims(now);
    if (moved || an) E.lastMove = now;
    if (waitFrame(now)) again = true;
    else if (moved || an || E.dirty) {
      E.dirty = false;
      draw(now, moved || !!E.fly);
      E.idle = 0;
      again = true;
    } else again = E.idle++ < 4;
  } finally {
    E.raf = again ? requestAnimationFrame(loop) : 0;
  }
  if (!again) { E.frameT.length = 0; E.lastDraw = 0; onIdle(); }
}
// Frames that are not drawn: while lighter shaders are being built, and while the app finds out why the map was slow. Slow
// drawing, or a browser that gives fewer frames by itself (an iPhone in Low Power Mode gives 30 a second)? Eight frames
// without drawing tell. Fingers never wait: with one on the map everything is drawn and nothing about the quality changes.
function waitFrame(now) {
  if (E.ctl.busy() || E.fly) { if (E.slow) E.slow.t.length = E.slow.last = 0; return false; }
  if (E.hold) {
    if (!E.hold.ready) return true;
    const next = E.hold.next;
    E.hold = null;
    setTier(next);
  }
  const q = E.slow;
  if (!q) return false;
  if (q.last) q.t.push(now - q.last);
  q.last = now;
  if (q.t.length < 8) return true;
  E.slow = null; E.lastDraw = 0; E.dirty = true;
  E.base = clamp(pct(q.t.slice(2), 0.5), 8, 34);   // the first two frames may still wait for the last drawing
  if (q.ms > slowAt()) stepDownTier();
  return !!E.hold;
}
const slowAt = () => Math.max(28, (E.base || 16) * 1.5);
function draw(now, moving) {
  const cam = E.cam;
  followTerrain();
  const t = E.ctl.target, d = cam.position.distanceTo(t);
  cam.near = clamp(d * 0.02, 2, 1500);
  cam.far = d * 14 + 12000;
  cam.updateProjectionMatrix();
  const fn = d * 1.6, ff = d * 6.5 + 6000;
  E.scene.fog.near = fn; E.scene.fog.far = ff;
  E.U.fogN.value = fn; E.U.fogF.value = ff;
  E.U.tk.value = lerp(0.3, 0.55, clamp((d - 700) / 7000, 0, 1));
  E.U.tk2.value = lerp(0, 0.34, clamp((d - 1500) / 9000, 0, 1));
  applyLOD();
  E.R.render(E.scene, cam);
  placeLabels();
  // quality step-down: only frames of a moving map count, once the city is complete and has risen.
  // While a city loads, draws come whenever a batch of chunks lands: those gaps are build speed, not drawing cost.
  if (moving && E.built && !E.R.shadowMap.autoUpdate && E.lastDraw && !E.manual) {
    const dt = now - E.lastDraw;
    if (dt < 200) {
      E.frameT.push(dt);
      if (E.frameT.length > 20) E.frameT.shift();
      if (E.frameT.length === 20 && !E.slow && pct(E.frameT, 0.5) > slowAt()) { E.slow = { ms: pct(E.frameT, 0.5), t: [], last: 0 }; E.frameT.length = 0; }
    }
  }
  E.lastDraw = now;
}
function onIdle() { scheduleShadow(); }
// refit the static shadow map once the view has rested for 250 ms
function scheduleShadow() {
  if (!E.R.shadowMap.enabled) return;
  const wait = 250 - (clock() - E.lastMove);
  if (wait <= 0) { fitShadow(false); return; }
  if (E.manual) return;
  clearTimeout(E.shT);
  E.shT = setTimeout(scheduleShadow, wait + 5);
}
// keep the orbit target on the ground and the camera above it
function followTerrain() {
  if (!E.C) return;
  const t = E.ctl.target, cp = E.cam.position;
  // the middle of the clear map stays over the city; fingers may pull it past the edge for a moment (MapCtl.edge, spring)
  if (!E.ctl.loose && !E.fly) { const [x, z] = beyond(clearMid(camState(), E.off)); if (x || z) { cp.x -= x; cp.z -= z; t.x -= x; t.z -= z; } }
  const gy = hT(t.x, t.z);
  if (Math.abs(gy - t.y) > 0.01) { const dy = gy - t.y; t.y += dy; cp.y += dy; }
  const gc = hT(cp.x, cp.z) + GEST.CAM_MIN;
  if (cp.y < gc) cp.y = gc;
}

// static shadow map, refitted to the view when the camera rests
function fitShadow(force) {
  if (!E.sun || !E.C) return;
  const t = E.ctl.target, d = E.cam.position.distanceTo(t), R = clamp(d * 0.9, 300, 30000), cs = camState();
  if (!E.R.shadowMap.enabled) return;
  // the map holds only the chunks that were in view when it was drawn, so a turn or tilt of 30° needs a new one
  const turned = E.sf ? Math.abs(Math.atan2(Math.sin(cs.a - E.sf.a), Math.cos(cs.a - E.sf.a))) : 0, tilted = E.sf ? Math.abs(cs.p - E.sf.p) : 0;
  if (!force && E.sf && Math.abs(R - E.sf.R) / R < 0.25 && Math.hypot(t.x - E.sf.x, t.z - E.sf.z) < R * 0.25 && turned < Math.PI / 6 && tilted < Math.PI / 6) return;
  E.stat.shadow++;
  E.sf = { R, x: t.x, z: t.z, a: cs.a, p: cs.p };
  const s = E.sun, c = s.shadow.camera, L0 = 12000;
  s.target.position.set(t.x, t.y, t.z);
  s.position.set(t.x + SUN.x * L0, t.y + SUN.y * L0, t.z + SUN.z * L0);
  c.left = -R; c.right = R; c.top = R; c.bottom = -R; c.near = 100; c.far = L0 * 2.2;
  // The map holds the far sides of buildings, so a gap of a third of its pixel is enough. (A fixed share of the depth
  // came to 13 m: low houses had no shadow at all, and the shadows of tall ones stood apart from them.)
  s.shadow.bias = (-0.35 * 2 * R) / s.shadow.mapSize.x / (c.far - c.near);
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
// turn the map back to north about a ground point; the place and the zoom stay with the fingers, so it runs along with a
// pinch or a drag
function turnNorth(P) {
  const s = camState(), a = Math.atan2(Math.sin(s.a), Math.cos(s.a));
  let done = 0;
  if (E.north) E.anims = E.anims.filter(x => x !== E.north);
  E.north = anim(reduceMotion() ? 1 : 350 + 250 * Math.abs(a), t => { const k = easeIO(t); E.ctl.apply(E.ctl.turnAbout(P, -a * (k - done))); done = k; }, () => { E.north = null; });
}
function flyTo(to, ms = 1300) {
  cancelFly();
  E.ctl.stopAnims(); E.ctl.loose = false;
  if (E.north) { E.anims = E.anims.filter(a => a !== E.north); E.north = null; }
  // the flight goes from place to place in the middle of the clear map; E.to and E.off: where it ends, and for which margins
  const off = panelOffset(), from = camState(), A = clearMid(from, off), B = clearMid(to, off);
  E.to = to; E.off = off;
  let da = to.a - from.a;
  while (da > Math.PI) da -= 2 * Math.PI;
  while (da < -Math.PI) da += 2 * Math.PI;
  if (reduceMotion()) ms = 1;
  E.fly = anim(ms, t => {
    const k = easeIO(t);
    setCam(aim([lerp(A[0], B[0], k), lerp(A[1], B[1], k)], { d: Math.exp(lerp(Math.log(from.d), Math.log(to.d), k)), p: lerp(from.p, to.p, k), a: from.a + da * k }, off));
  }, () => { E.fly = null; fitShadow(true); });
}
function fitDist(w, h, p) {
  const fov = (E.cam.fov * Math.PI) / 180, asp = E.cam.aspect, off = panelOffset();
  const effW = Math.max(200, E.W - off.l - off.r) / E.W, effH = Math.max(200, E.H - off.t - off.b) / E.H;
  const dh = (h * (0.55 + 0.45 * Math.cos(p))) / (2 * Math.tan(fov / 2) * effH);
  const dw = w / (2 * Math.tan(fov / 2) * asp * effW);
  return Math.max(dh, dw) * 1.08;
}
// Where the camera must look for a place to stand in the middle of the part of the map that is left clear: the way back
// along the ground from that middle to the middle of the screen. The view is tilted, so the ground is met by the ray itself.
function viewShift(d, p, a, off = panelOffset()) {
  const t2 = Math.tan((E.cam.fov * Math.PI) / 360), up = Math.min(Math.atan(((off.b - off.t) / E.H) * t2), 1.38 - p), h = d * Math.cos(p);
  const sy = h * Math.tan(p + up) - d * Math.sin(p), sx = (((off.l - off.r) / E.H) * t2 * h * Math.cos(up)) / Math.cos(p + up);
  return { x: -sx * Math.cos(a) + sy * Math.sin(a), z: sx * Math.sin(a) + sy * Math.cos(a) };
}
// the outermost points of an outline (flat rings of x, z) with the height of the ground under them
function outlinePts(rings) {
  const all = [];
  for (const r of rings) for (let i = 0; i < r.length; i += 2) all.push([r[i], hT(r[i], r[i + 1]), r[i + 1]]);
  return hull(all);
}
// The view, tilted by p and turned by a, that shows all of an outline inside the part of the map that is left clear;
// `air`: the free margin around it, as a share of that part's smaller side.
function fitView(pts, p, a, air) {
  const off = panelOffset(), c = Math.cos(a), n = Math.sin(a), m = Math.max(12, air * Math.min(E.W - off.l - off.r, E.H - off.t - off.b));
  const scr = { W: E.W, H: E.H, t2: Math.tan((E.cam.fov * Math.PI) / 360), off };
  let x = 0, z = 0, d = 0;
  // heights count from the ground in the middle of the view, which the first pass finds
  for (let k = 0; k < 2; k++) { const y0 = hT(x, z), v = fitOutline(pts.map(q => [q[0] * c - q[2] * n, q[1] - y0, q[0] * n + q[2] * c]), scr, p, m); x = v.x * c + v.z * n; z = v.z * c - v.x * n; d = v.d; }
  return { x, z, d, p, a };
}
const cityOutline = C => C.outline || (C.outline = outlinePts(C.region.length ? C.region.map(pg => pg[0]) : [[C.bbox[0], C.bbox[1], C.bbox[2], C.bbox[1], C.bbox[2], C.bbox[3], C.bbox[0], C.bbox[3]]]));
const CITY_AIR = 0.035;   // free margin around the city, see fitView
// the usual view of a city, on every screen: its whole outline, north up
function homeCam() {
  const v = fitView(cityOutline(E.C), isPhone() ? 0.8 : 0.9, 0, CITY_AIR);
  v.d = Math.max(1200, v.d);
  // fingers can go a little farther out than this view
  E.ctl.maxDistance = Math.max(GEST.D_MAX, v.d * 1.15);
  return v;
}
function homeView(ms = 1400) { if (E.C) flyTo(E.home = homeCam(), ms); }
const sameCam = (a, b, k = 0.01) => Math.hypot(a.x - b.x, a.z - b.z) < b.d * k && Math.abs(a.d / b.d - 1) < k && Math.abs(a.p - b.p) < 0.02 && Math.abs(Math.sin((a.a - b.a) / 2)) < 0.01;
// The card, the chat or the sheet took a part of the map or gave it back, or the screen was turned: the view of the whole
// city is fitted anew, and any other place stays in the middle of the part that is left clear.
function recompose(ms = 500) {
  if (!E.ok) { if (CURC) draw2D(); return; }
  requestRender();
  if (!E.built || E.ctl.ptrs.size || (!SH.on && isPhone() && S.sheet === 'full')) return;
  if (SH.on) { showView(ms); return; }
  const c = E.fly ? E.to : camState(), home = TOUR.on || (E.home && sameCam(c, E.home)), v = home ? homeCam() : aim(clearMid(c, E.off), c);
  if (sameCam(v, c, 0.002)) return;
  if (home) homeView(ms); else flyTo(v, ms);
}
let ROOM = 0;
function recomposeSoon(wait) { clearTimeout(ROOM); ROOM = setTimeout(recompose, wait); }
// centre of the built-up core: district centroids weighted by their number of buildings
function coreCenter() {
  let sx = 0, sz = 0, sw = 0;
  (E.zones || []).forEach(d => { const w = (d.m && d.m.nb) || 1; sx += d.cen[0] * w; sz += d.cen[1] * w; sw += w; });
  return sw ? [sx / sw, sz / sw] : [0, 0];
}
function flyDistrict(i, ms = 1200) {
  if (!E.zones || !E.zones[i]) return;
  const cs = camState(), v = fitView(outlinePts(E.zones[i].rings), Math.min(cs.p, 0.95), cs.a, 0.06);
  v.d = Math.max(700, v.d);
  flyTo(v, ms);
}
// While the camera goes round the whole city, a long city lies across the screen, then along it: the view glides after
// the one that fits the outline at this angle, so the city is never cut and never small.
function keepWhole(s, dt) {
  const v = fitView(cityOutline(E.C), s.p, s.a, CITY_AIR), k = 1 - Math.exp(-dt / 700), A = clearMid(s), B = clearMid(v);
  E.ctl.maxDistance = Math.max(E.ctl.maxDistance, v.d * 1.15);   // a tall city needs more distance once it lies across a phone
  return aim([lerp(A[0], B[0], k), lerp(A[1], B[1], k)], { ...s, d: s.d * Math.pow(v.d / s.d, k) });
}
function orbit(on) {
  if (!E.ctl) return false;
  E.ctl.autoRotate = on;
  E.ctl.frame = on && E.C && (TOUR.on || (E.home && sameCam(camState(), E.home))) ? keepWhole : null;
  E.ctl.autoRotateSpeed = isPhone() ? 0.9 : 0.6;
  requestRender();
  return on;
}
// the buttons: the place in the middle stays there, and quick presses add up
function reView(f, ms) { const s = E.fly ? E.to : camState(); flyTo(aim(clearMid(s, E.fly ? E.off : undefined), { ...s, ...f(s) }), ms); }
function zoomBy(k) { reView(s => { const d = clamp(s.d * k, E.ctl.minDistance, E.ctl.maxDistance); return { d, p: Math.min(s.p, tiltLimit(d)) }; }, 450); }
function tiltToggle() { reView(s => ({ p: s.p > 0.35 ? 0.02 : 0.9 }), 700); }
function riseIn(ms = 2300) {
  E.R.shadowMap.autoUpdate = true;
  fitShadow(true);
  const from = E.U.rise.value;
  anim(reduceMotion() ? 1 : ms, t => { E.U.rise.value = lerp(from, 1, easeOut(t)); }, () => { E.R.shadowMap.autoUpdate = false; fitShadow(true); });
}
function sinkOut(ms = 450) {
  return new Promise(res => {
    if (!E.city || reduceMotion()) { res(); return; }
    E.R.shadowMap.autoUpdate = true;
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
// a label stands for its district: a press on it means that one, whatever ground lies under the letters
function labelAt(cx, cy) {
  const l = E.labels.find(({ box: b }) => b && cx >= b[0] - 4 && cx <= b[2] + 4 && cy >= b[1] - 4 && cy <= b[3] + 4);
  return l ? l.i : -1;
}
function pickAt(cx, cy) {
  if (!E.grid) return { i: -1, g: null };
  const on = labelAt(cx, cy);
  if (on >= 0) return { i: on, g: null };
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
function makeLabels(zones) {
  const host = $('#labels');
  host.innerHTML = '';
  E.labels = zones.map((d, i) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'lb';
    el.dataset.act = 'pick:' + i;
    host.appendChild(el);
    const spots = labelSpots((x, z) => E.grid.at(x, z) === i, ringsBBox(d.rings), d.cen).map(([x, z]) => [x, hT(x, z) + 30, z]);
    return { el, i, spots, at: [], w: 0, h: 0, sw: 0, k: -1, sm: false, t: -1e9, box: null };
  });
  fillLabels();
}
function fillLabels() {
  if (!CITY) return;
  E.labels.forEach(l => {
    const d = CITY.ds[l.i];
    if (!d) return;
    // a tablet: the name, then the value on a chip in the district's own colour on the map (deepened when white
    // text is needed, so the value always reads at 4.5:1)
    const bg = lensHex(S.lens, d), light = contrast(bg, '#121A21') >= 4.5, chip = light ? bg : inkFor(bg, '#FFFFFF', 4.5);
    l.el.innerHTML = `<b>${esc(dl(d))}</b><i style="background:${chip};color:${light ? '#121A21' : '#FFFFFF'}">${esc(lensFmt(S.lens, lensVal(S.lens, d)))}</i>`;
    l.el.classList.toggle('on', S.sel === l.i);
    l.el.setAttribute('aria-label', dn(d));
    l.w = 0;
  });
  requestRender();
}
const _v = new THREE.Vector3();
function placeLabels() {
  // compass needle follows the map's rotation (north is −z)
  const a = Math.round((camState().a * 180) / Math.PI);
  if (a !== E.northA) { E.northA = a; const n = $('#bNorth .nn'); if (n) n.style.transform = `rotate(${a}deg)`; }
  const me = placeMe();
  if (!E.labels.length || !CITY) return;
  const W = E.W, H = E.H, off = panelOffset(), now = clock(), show = E.U.rise.value > 0.6;
  // on a phone the buttons stand on the clear part of the map
  const btn = isPhone() && !document.body.classList.contains('sheet-up') ? $('#mapbtns').getBoundingClientRect() : null;
  // at rest all labels are laid out anew, five times a second at most
  const rest = now - E.lastMove > 250 && now - (E.labT0 || 0) > 190, how = rest ? 'rest' : E.ctl.autoRotate ? 'slow' : 'move';
  if (rest) E.labT0 = now;
  for (const l of E.labels) {
    if (!l.w) { l.el.classList.remove('sm'); l.w = l.el.offsetWidth || 90; l.h = l.el.offsetHeight || 34; l.sw = l.el.lastElementChild ? l.el.lastElementChild.offsetWidth + 6 : 40; }
    l.at = l.spots.map(p => { _v.set(p[0], p[1], p[2]).project(E.cam); return show && _v.z < 1 && _v.z > -1 ? [(_v.x * 0.5 + 0.5) * W, (-_v.y * 0.5 + 0.5) * H] : null; });
  }
  // the chosen district, then the smallest: it has the fewest places to choose from
  for (const l of E.labels) l.on = l.i === S.sel;
  const area = l => (CITY.ds[l.i] ? CITY.ds[l.i].area : 0), order = E.labels.slice().sort((a, b) => b.on - a.on || area(a) - area(b));
  E.labBusy = layLabels(order, btn && btn.width ? [[btn.left, btn.top, btn.right, btn.bottom]] : [], [off.l + 4, off.t + 4, W - off.r - 4, H - off.b - 4], now, how, me);
  for (const l of order) {
    if (l.box) l.el.style.transform = `translate(${Math.round(l.box[0])}px,${Math.round(l.box[1])}px)`;
    l.el.classList.toggle('sm', l.sm);
    l.el.classList.toggle('hid', !l.box);
  }
  clearTimeout(E.labT);
  if (E.labBusy && !E.manual) E.labT = setTimeout(placeLabels, 200);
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
  if (E.treePts) E.treePts.visible = !sat;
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
