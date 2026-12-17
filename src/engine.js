// ============ engine: white architectural model of the real city on real terrain (three.js) ============
// Performance: no post-processing; a frame is drawn only while something moves; static shadow map refitted
// when the camera rests; compact vertex formats; small buildings drawn as GPU instances.
const E = { ok: false, dirty: true, raf: 0, idle: 0, anims: [], labels: [], hoverD: -1, frameT: [], dprMax: 2, dpr: 1, manual: !!window.__UT_MANUAL, vt: 0, greenMeshes: [] };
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
  E.dprMax = Math.min(window.devicePixelRatio || 1, isPhone() ? 1.75 : 2);
  E.dpr = E.dprMax;
  R.setPixelRatio(E.dpr);
  R.outputColorSpace = THREE.SRGBColorSpace;
  R.toneMapping = THREE.NeutralToneMapping;
  R.toneMappingExposure = 1.0;
  R.shadowMap.enabled = true;
  R.shadowMap.type = THREE.PCFSoftShadowMap;
  R.shadowMap.autoUpdate = false;
  R.setClearColor(COL.bg, 1);
  host.appendChild(R.domElement);
  R.domElement.setAttribute('aria-label', 'Объёмная модель города');

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(COL.bg, 20000, 90000);
  E.scene = scene;
  const cam = new THREE.PerspectiveCamera(30, 1, 5, 300000);
  cam.position.set(0, 20000, 20000);
  E.cam = cam;
  scene.add(new THREE.HemisphereLight('#F3F6FA', '#D6D1C7', 0.85));
  const sun = new THREE.DirectionalLight('#FFF3E4', 2.85);
  sun.castShadow = true;
  const ms = Math.min(R.capabilities.maxTextureSize, isPhone() ? 2048 : 4096);
  sun.shadow.mapSize.set(ms, ms);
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
    pxk: { value: 0.001 }, pscale: { value: 600 }, stopOn: { value: 0 },
    fogC: { value: new THREE.Color(COL.bg) }, fogN: { value: 20000 }, fogF: { value: 90000 }
  };

  const ctl = new THREE.MapControls(cam, R.domElement);
  ctl.enableDamping = true;
  ctl.dampingFactor = 0.09;
  ctl.screenSpacePanning = false;
  ctl.maxPolarAngle = 1.22;
  ctl.minDistance = 90;
  ctl.maxDistance = 70000;
  ctl.zoomToCursor = true;
  ctl.rotateSpeed = 0.55;
  ctl.zoomSpeed = 1.2;
  ctl.addEventListener('start', () => { E.user = true; cancelFly(); if (ctl.autoRotate) { ctl.autoRotate = false; const b = $('#bOrbit'); if (b) b.setAttribute('aria-pressed', 'false'); } requestRender(); });
  ctl.addEventListener('change', requestRender);
  E.ctl = ctl;

  new ResizeObserver(resize).observe(host);
  E.host = host;
  resize();
  bindPointer(R.domElement);
  R.domElement.addEventListener('webglcontextlost', ev => { ev.preventDefault(); toast(L('Видеокарта сбросила 3D. Обновите страницу.', 'The GPU reset the 3D view. Reload the page.')); });
  E.ok = true;
  requestRender();
  return true;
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
  am.onBeforeCompile = sh => { sh.vertexShader = NFIX(sh.vertexShader); };
  am.customProgramCacheKey = () => 'ut-apron';
  E.city.add(new THREE.Mesh(ag, am));
}

// ---------------- materials ----------------
const NFIX = vs => vs.replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);');
const SATFN = `uniform sampler2D uSat; uniform vec4 uSB; uniform sampler2D uRamp; uniform float uSatOn; uniform float uSatCh;`;
function terrainMat() {
  const m = new THREE.MeshLambertMaterial({ color: COL.base });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uDist: E.U.dist, uDB: E.U.db, uPal: E.U.pal, uK: E.U.tk, uBase: E.U.base, uPlate: E.U.plate, uCont: E.U.cont, uElev: E.U.elev, uSat: E.U.sat, uSB: E.U.sb, uRamp: E.U.ramp, uSatOn: E.U.satOn, uSatCh: E.U.satCh });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D uDist; uniform vec4 uDB; uniform sampler2D uPal; uniform float uK; uniform vec3 uBase; uniform vec3 uPlate; uniform vec3 uCont; uniform float uElev;
${SATFN}
varying vec3 vW;`).replace('#include <color_fragment>', `#include <color_fragment>
{ vec2 du = (vW.xz - uDB.xy) * uDB.zw;
  float inb = step(0.0, du.x) * step(0.0, du.y) * step(du.x, 1.0) * step(du.y, 1.0);
  float did = inb > 0.5 ? floor(texture2D(uDist, du).r * 255.0 + 0.5) : 255.0;
  vec3 col = uBase;
  if (did < 254.5) {
    col = uPlate;
    float em = 1.0;
    if (did < 249.5) { vec4 pc = texture2D(uPal, vec2((did + 0.5) / ${PAL_N}.0, 0.5)); em = pc.a; col = mix(uPlate, pc.rgb, uK * mix(0.22, 1.0, pc.a)); }
    if (uSatOn > 0.5) { vec4 s = texture2D(uSat, (vW.xz - uSB.xy) * uSB.zw); if (s.b > 0.5) { vec3 rc = texture2D(uRamp, vec2(mix(s.r, s.g, uSatCh), 0.5)).rgb; col = mix(uPlate, rc, 0.9 * mix(0.3, 1.0, em)); } }
  } else {
    float hh = (vW.y + uElev) / 50.0; float fw = max(fwidth(hh), 1e-4);
    float ln = 1.0 - smoothstep(0.0, 1.3, abs(fract(hh + 0.5) - 0.5) / fw);
    float major = 1.0 - smoothstep(0.0, 1.3, abs(fract(hh / 5.0 + 0.5) - 0.5) / (fw / 5.0));
    col = mix(col, uCont, clamp(ln * 0.28 + major * 0.32, 0.0, 0.5) * (1.0 - smoothstep(0.35, 0.9, fw)));
  }
  diffuseColor.rgb = col; }`);
  };
  m.customProgramCacheKey = () => 'ut-terrain';
  return m;
}
function drapeMat(color, order) {
  const m = new THREE.MeshLambertMaterial({ color, flatShading: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -(3 + order * 3), side: THREE.DoubleSide });
  m.onBeforeCompile = sh => { sh.vertexShader = NFIX(sh.vertexShader); };
  m.customProgramCacheKey = () => 'ut-drape';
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
    Object.assign(sh.uniforms, { uW, uP, uC, uPxK: E.U.pxk });
    sh.vertexShader = NFIX(sh.vertexShader).replace('#include <common>', '#include <common>\nattribute vec4 ex; uniform float uW[8]; uniform float uP[8]; uniform vec3 uC[8]; uniform float uPxK; varying vec3 vRC;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
{ int ci = int(ex.z + 0.5); float dc = length(cameraPosition - transformed); float hw = 0.5 * max(uW[ci], uP[ci] * dc * uPxK);
  transformed.x += ex.x / 64.0 * hw; transformed.z += ex.y / 64.0 * hw; vRC = uC[ci]; }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRC;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = vRC;');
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

// ---------------- geometry builders ----------------
const earcut = THREE.earcut;
// triangulate polygons, split large triangles and lift them onto the terrain
function drapeGeo(polys, maxEdge = 70, lift = 0.4) {
  const P = [], I = [];
  const mids = new Map();
  const add = (x, z) => { P.push(x, z); return P.length / 2 - 1; };
  const mid = (a, b) => { const k = a < b ? a * 4194304 + b : b * 4194304 + a; let m = mids.get(k); if (m == null) { m = add((P[2 * a] + P[2 * b]) / 2, (P[2 * a + 1] + P[2 * b + 1]) / 2); mids.set(k, m); } return m; };
  const L2 = maxEdge * maxEdge;
  const d2 = (a, b) => { const dx = P[2 * a] - P[2 * b], dz = P[2 * a + 1] - P[2 * b + 1]; return dx * dx + dz * dz; };
  const split = (a, b, c, depth) => {
    const ab = d2(a, b), bc = d2(b, c), ca = d2(c, a), mx = Math.max(ab, bc, ca);
    if (mx <= L2 || depth > 12) { I.push(a, b, c); return; }
    if (mx === ab) { const m = mid(a, b); split(a, m, c, depth + 1); split(m, b, c, depth + 1); }
    else if (mx === bc) { const m = mid(b, c); split(a, b, m, depth + 1); split(a, m, c, depth + 1); }
    else { const m = mid(c, a); split(a, b, m, depth + 1); split(m, b, c, depth + 1); }
  };
  for (const p of polys) {
    const flat = [], holes = [], v0 = P.length / 2;
    p.forEach((r, k) => { if (k) holes.push(flat.length / 2); for (let i = 0; i < r.length; i += 2) { flat.push(r[i], r[i + 1]); add(r[i], r[i + 1]); } });
    const tri = earcut(flat, holes.length ? holes : null, 2);
    mids.clear();
    for (let i = 0; i < tri.length; i += 3) split(v0 + tri[i], v0 + tri[i + 1], v0 + tri[i + 2], 0);
  }
  const n = P.length / 2, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const x = P[2 * i], z = P[2 * i + 1]; pos[3 * i] = x; pos[3 * i + 1] = hT(x, z) + lift; pos[3 * i + 2] = z; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(new THREE.BufferAttribute(n > 65535 ? new Uint32Array(I) : new Uint16Array(I), 1));
  g.computeBoundingSphere();
  return g;
}
function ribbonGeo(lines, maxSeg = 60, lift = 0.6) {
  // lines: [{ p: Float32Array(x,z,...), c: class 0..7, closed }] — long segments are split so ribbons follow the terrain
  let ns = 0;
  for (const l of lines) {
    const p = l.p, n = p.length / 2, m = n - 1 + (l.closed ? 1 : 0);
    for (let i = 0; i < m; i++) { const j = (i + 1) % n, Ln = Math.hypot(p[2 * j] - p[2 * i], p[2 * j + 1] - p[2 * i + 1]); ns += Math.max(1, Math.ceil(Ln / maxSeg)); }
  }
  const pos = new Float32Array(ns * 12), ex = new Int8Array(ns * 16), big = ns * 4 > 65535;
  const idx = big ? new Uint32Array(ns * 6) : new Uint16Array(ns * 6);
  let s = 0;
  for (const l of lines) {
    const p = l.p, n = p.length / 2, m = n - 1 + (l.closed ? 1 : 0);
    for (let i = 0; i < m; i++) {
      const j = (i + 1) % n, ax0 = p[2 * i], az0 = p[2 * i + 1], bx0 = p[2 * j], bz0 = p[2 * j + 1];
      let dx = bx0 - ax0, dz = bz0 - az0;
      const len = Math.hypot(dx, dz) || 1, k = Math.max(1, Math.ceil(len / maxSeg));
      dx /= len; dz /= len;
      const nx = -dz, nz = dx;
      for (let q = 0; q < k; q++) {
        const t0 = q / k, t1 = (q + 1) / k, ax = ax0 + (bx0 - ax0) * t0, az = az0 + (bz0 - az0) * t0, bx = ax0 + (bx0 - ax0) * t1, bz = az0 + (bz0 - az0) * t1;
        const ha = hT(ax, az) + lift, hb = hT(bx, bz) + lift, v = s * 4, o = v * 3;
        pos[o] = ax; pos[o + 1] = ha; pos[o + 2] = az; pos[o + 3] = ax; pos[o + 4] = ha; pos[o + 5] = az;
        pos[o + 6] = bx; pos[o + 7] = hb; pos[o + 8] = bz; pos[o + 9] = bx; pos[o + 10] = hb; pos[o + 11] = bz;
        const capA = q === 0 ? 1 : 0, capB = q === k - 1 ? 1 : 0;
        const off = [-dx * capA + nx, -dz * capA + nz, -dx * capA - nx, -dz * capA - nz, dx * capB + nx, dz * capB + nz, dx * capB - nx, dz * capB - nz];
        for (let e = 0; e < 4; e++) { const w = (v + e) * 4; ex[w] = Math.round(off[2 * e] * 64); ex[w + 1] = Math.round(off[2 * e + 1] * 64); ex[w + 2] = l.c; ex[w + 3] = 0; }
        const qq = s * 6;
        idx[qq] = v; idx[qq + 1] = v + 2; idx[qq + 2] = v + 1; idx[qq + 3] = v + 1; idx[qq + 4] = v + 2; idx[qq + 5] = v + 3;
        s++;
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('ex', new THREE.BufferAttribute(ex, 4));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
  return g;
}
function addMesh(geo, mat, ro, shadow) {
  const m = new THREE.Mesh(geo, mat);
  m.renderOrder = ro;
  m.frustumCulled = false;
  if (shadow) m.receiveShadow = true;
  E.city.add(m);
  return m;
}

// buildings of a group of tiles → Int16 positions (units of u from the group origin; decimetres up incl. terrain)
function tileGeo(list, gx, gz, C, G) {
  const u = C.meta.u, T = C.meta.tile, OX = gx * T, OZ = gz * T;
  let nv = 0, ni = 0;
  for (const t of list) {
    const a = t.a;
    for (let i = 0; i < a.length;) {
      i += 2;
      const k = a[i++];
      let V = 0;
      for (let r = 0; r < k; r++) { const m = a[i++]; V += m; i += 2 * m; }
      nv += V * 2; ni += V * 6 + Math.max(0, V + 2 * (k - 1) - 2) * 3;
    }
  }
  const pos = new Int16Array(nv * 3), did = new Uint8Array(nv), by = new Int16Array(nv), idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  let v = 0, ii = 0;
  const flat = [], holes = [];
  for (const t of list) {
  const a = t.a, ox = t.tx * T, oz = t.tz * T, sx = Math.round((ox - OX) / u), sz = Math.round((oz - OZ) / u);
  for (let i = 0; i < a.length;) {
    const h = a[i++], mh = a[i++], k = a[i++], v0 = v;
    flat.length = 0; holes.length = 0;
    let cx = 0, cz = 0, cn = 0, base = Infinity;
    { let j = i; const m = a[j++]; let x = a[j++], z = a[j++]; for (let q = 0; q < m; q++) { if (q) { x += a[j++]; z += a[j++]; } const g = hT(ox + x * u, oz + z * u); if (g < base) base = g; } }
    const bdm = Math.round(base * 10), bot = bdm + mh - 3, top = bdm + h;
    for (let r = 0; r < k; r++) {
      const m = a[i++], rs = v, f0 = flat.length;
      if (r) holes.push(f0 / 2);
      let x = a[i++], z = a[i++];
      for (let q = 0; q < m; q++) {
        if (q) { x += a[i++]; z += a[i++]; }
        const o = v * 3;
        pos[o] = x + sx; pos[o + 1] = bot; pos[o + 2] = z + sz;
        pos[o + 3] = x + sx; pos[o + 4] = top; pos[o + 5] = z + sz;
        v += 2;
        flat.push(x, z);
        if (!r) { cx += x; cz += z; cn++; }
      }
      let s2 = 0;
      for (let q = 0, w = m - 1; q < m; w = q++) s2 += flat[f0 + 2 * w] * flat[f0 + 2 * q + 1] - flat[f0 + 2 * q] * flat[f0 + 2 * w + 1];
      const out = r === 0 ? s2 > 0 : s2 < 0;
      for (let q = 0; q < m; q++) {
        const A = rs + 2 * q, B = rs + 2 * ((q + 1) % m);
        if (out) { idx[ii++] = A; idx[ii++] = B + 1; idx[ii++] = B; idx[ii++] = A; idx[ii++] = A + 1; idx[ii++] = B + 1; }
        else { idx[ii++] = A; idx[ii++] = B; idx[ii++] = B + 1; idx[ii++] = A; idx[ii++] = B + 1; idx[ii++] = A + 1; }
      }
    }
    const tri = earcut(flat, holes.length ? holes : null, 2);
    for (let q = 0; q + 2 < tri.length && ii + 3 <= idx.length; q += 3) {
      const a0 = tri[q], a1 = tri[q + 1], a2 = tri[q + 2];
      const cr = (flat[2 * a1] - flat[2 * a0]) * (flat[2 * a2 + 1] - flat[2 * a0 + 1]) - (flat[2 * a1 + 1] - flat[2 * a0 + 1]) * (flat[2 * a2] - flat[2 * a0]);
      idx[ii++] = v0 + 2 * a0 + 1;
      if (cr < 0) { idx[ii++] = v0 + 2 * a1 + 1; idx[ii++] = v0 + 2 * a2 + 1; } else { idx[ii++] = v0 + 2 * a2 + 1; idx[ii++] = v0 + 2 * a1 + 1; }
    }
    const d = G ? G.at(ox + (cx / cn) * u, oz + (cz / cn) * u) : 255;
    did.fill(d >= 250 ? PAL_N - 1 : d, v0, v);
    by.fill(bdm, v0, v);
  }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('did', new THREE.BufferAttribute(did, 1));
  g.setAttribute('by', new THREE.BufferAttribute(by, 1));
  g.setIndex(new THREE.BufferAttribute(ii < idx.length ? idx.subarray(0, ii) : idx, 1));
  g.computeBoundingSphere();
  return g;
}
// rectangular buildings of one tile → instanced unit boxes
let BOXBASE = null;
function boxGeo(list, C, G, minA) {
  const u = C.meta.u, T = C.meta.tile;
  let n0 = 0;
  for (const t of list) n0 += t.a.length / 6;
  if (!BOXBASE) {
    BOXBASE = { p: new Float32Array([-0.5, 0, -0.5, 0.5, 0, -0.5, 0.5, 0, 0.5, -0.5, 0, 0.5, -0.5, 1, -0.5, 0.5, 1, -0.5, 0.5, 1, 0.5, -0.5, 1, 0.5]),
      i: new Uint16Array([4, 7, 6, 4, 6, 5, 0, 4, 5, 0, 5, 1, 3, 2, 6, 3, 6, 7, 1, 5, 6, 1, 6, 2, 0, 3, 7, 0, 7, 4]) };
  }
  const iP = new Float32Array(n0 * 4), iS = new Float32Array(n0 * 3), iD = new Uint8Array(n0);
  let n = 0, x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity, hm = -Infinity, hl = Infinity;
  for (const t of list) {
  const a = t.a, ox = t.tx * T, oz = t.tz * T;
  for (let i = 0; i < a.length; i += 6) {
    const A = a[i + 2] * a[i + 3] * u * u;
    if (A < minA) continue;
    const x = ox + a[i] * u, z = oz + a[i + 1] * u, la = a[i + 2] * u, lb = a[i + 3] * u, ang = (a[i + 4] / 1000) * Math.PI, h = a[i + 5] / 10;
    const ca = Math.cos(ang) * 0.5, sa = Math.sin(ang) * 0.5;
    let base = Infinity;
    for (let c = 0; c < 4; c++) {
      const sx = c & 1 ? 1 : -1, sz = c & 2 ? 1 : -1, px = sx * la * ca - sz * lb * sa, pz = sx * la * sa + sz * lb * ca, g = hT(x + px, z + pz);
      if (g < base) base = g;
    }
    iP[n * 4] = x; iP[n * 4 + 1] = z; iP[n * 4 + 2] = base; iP[n * 4 + 3] = h;
    iS[n * 3] = la; iS[n * 3 + 1] = lb; iS[n * 3 + 2] = ang;
    const d = G ? G.at(x, z) : 255;
    iD[n] = d >= 250 ? PAL_N - 1 : d;
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; if (base + h > hm) hm = base + h; if (base < hl) hl = base;
    n++;
  }
  }
  if (!n) return null;
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(BOXBASE.p, 3));
  g.setIndex(new THREE.BufferAttribute(BOXBASE.i, 1));
  g.setAttribute('iP', new THREE.InstancedBufferAttribute(n < n0 ? iP.slice(0, n * 4) : iP, 4));
  g.setAttribute('iS', new THREE.InstancedBufferAttribute(n < n0 ? iS.slice(0, n * 3) : iS, 3));
  g.setAttribute('iD', new THREE.InstancedBufferAttribute(n < n0 ? iD.slice(0, n) : iD, 1));
  g.instanceCount = n;
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3((x0 + x1) / 2, (hm + hl) / 2, (z0 + z1) / 2), Math.hypot(x1 - x0, z1 - z0, hm - hl) / 2 + 60);
  return g;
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
  ['distTex', 'satTex'].forEach(k => { if (E[k]) { E[k].dispose(); E[k] = null; } });
  E.city = null; E.selMesh = null; E.hovMesh = null; E.bldMeshes = []; E.greenMeshes = []; E.T = null;
}
async function buildScene(C, zones, onStep) {
  disposeCity();
  const grp = new THREE.Group();
  E.city = grp; E.C = C; E.bldMeshes = []; E.greenMeshes = [];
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
  if (C.sat) {
    E.satTex = new THREE.Texture(C.sat.bmp);
    E.satTex.flipY = false; E.satTex.colorSpace = THREE.NoColorSpace; E.satTex.generateMipmaps = false;
    E.satTex.minFilter = THREE.LinearFilter; E.satTex.magFilter = THREE.LinearFilter;
    E.satTex.needsUpdate = true;
    E.U.sat.value = E.satTex;
    const w = C.sat.w * C.sat.cell;
    E.U.sb.value.set(-C.sat.half, -C.sat.half, 1 / w, 1 / w);
  }
  buildTerrain(C);
  await nextFrame();
  onStep && onStep(0.06);
  if (C.green.grass.length) E.greenMeshes.push(addMesh(drapeGeo(C.green.grass), drapeMat(COL.grass, 0), 3, true));
  if (C.green.park.length) E.greenMeshes.push(addMesh(drapeGeo(C.green.park), drapeMat(COL.park, 1), 4, true));
  if (C.green.wood.length) E.greenMeshes.push(addMesh(drapeGeo(C.green.wood), drapeMat(COL.wood, 2), 5, true));
  if (C.water.length) addMesh(drapeGeo(C.water, 90, 0.5), drapeMat(COL.water, 3), 6, true);
  if (C.rivers.length) {
    const cls = w => (w < 6 ? 0 : w < 15 ? 1 : w < 35 ? 2 : w < 70 ? 3 : 4);
    addMesh(ribbonGeo(C.rivers.map(r => ({ p: r.p, c: cls(r.w) }))), ribbonMat([4, 10, 24, 50, 90], [1.1, 1.5, 2.1, 2.6, 3], Array(5).fill(COL.river), 4), 7, true);
  }
  await nextFrame();
  onStep && onStep(0.12);
  const roads = C.roads.slice().sort((a, b) => b.c - a.c);
  addMesh(ribbonGeo(roads.map(r => ({ p: r.p, c: r.c }))), ribbonMat([24, 18, 14, 11, 8, 5, 6], [2.4, 2.1, 1.8, 1.5, 1.0, 0.65, 0.8], [COL.road, COL.road, COL.road, COL.road, COL.road, COL.road, '#FAFAF7'], 5), 8, true);
  if (C.rails.length) addMesh(ribbonGeo(C.rails.map(r => ({ p: r.p, c: r.c }))), ribbonMat([3.2, 2.2], [1.1, 0.9], [COL.rail, '#C2C6C8'], 6), 9, true);
  const bl = [];
  zones.forEach(d => d.rings.forEach(r => bl.push({ p: r, c: 0, closed: true })));
  addMesh(ribbonGeo(bl, 80, 1.0), ribbonMat([7], [1.3], [COL.border], 7), 10, false);
  const ol = [];
  C.region.forEach(p => ol.push({ p: p[0], c: 0, closed: true }));
  if (ol.length) addMesh(ribbonGeo(ol, 80, 1.0), ribbonMat([10], [1.7], [COL.edge], 7), 10, false);
  await nextFrame();
  onStep && onStep(0.2);
  const bm = bldMat(), dm = bldDepthMat(), xm = boxMat(), xdm = boxDepthMat(), u = C.meta.u, T = C.meta.tile, minA = isPhone() ? 30 : 0;
  let t0 = performance.now(), done = 0;
  const groups = list => { const m = new Map(); for (const t of list) { const k = Math.floor(t.tx / 3) + ',' + Math.floor(t.tz / 3); (m.get(k) || m.set(k, []).get(k)).push(t); } return [...m.entries()].map(([k, v]) => ({ gx: +k.split(',')[0] * 3, gz: +k.split(',')[1] * 3, v })); };
  const PG = groups(C.tiles), BG = groups(C.boxes);
  const total = PG.length + BG.length;
  for (const pg of PG) {
    const g = tileGeo(pg.v, pg.gx, pg.gz, C, E.grid), m = new THREE.Mesh(g, bm);
    m.position.set(pg.gx * T, 0, pg.gz * T);
    m.scale.set(u, 0.1, u);
    m.castShadow = true; m.receiveShadow = true;
    m.customDepthMaterial = dm;
    m.renderOrder = 20;
    grp.add(m);
    E.bldMeshes.push(m);
    done++;
    if (performance.now() - t0 > 30) { onStep && onStep(0.2 + 0.72 * (done / total)); await nextFrame(); t0 = performance.now(); }
  }
  for (const bg of BG) {
    const g = boxGeo(bg.v, C, E.grid, minA);
    if (g) {
      const m = new THREE.Mesh(g, xm);
      m.castShadow = true; m.receiveShadow = true;
      m.customDepthMaterial = xdm;
      m.renderOrder = 20;
      grp.add(m);
      E.bldMeshes.push(m);
    }
    done++;
    if (performance.now() - t0 > 30) { onStep && onStep(0.2 + 0.72 * (done / total)); await nextFrame(); t0 = performance.now(); }
  }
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
  E[key] = addMesh(ribbonGeo(lines, 80, 1.5), ribbonMat([kind === 'sel' ? 5 : 3], [kind === 'sel' ? 3 : 2], [kind === 'sel' ? COL.sel : COL.hov], 9), kind === 'sel' ? 13 : 12, false);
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
    if (moved || an || E.dirty || k === n - 1) { E.dirty = false; if (k === n - 1 || k % 6 === 0) draw(E.vt); }
  }
  fitShadow(false);
  if (E.R.shadowMap.needsUpdate) draw(E.vt);
}
function loop(now) {
  E.raf = 0;
  const moved = E.ctl.update();
  const an = tickAnims(now);
  if (moved || an || E.dirty) {
    E.dirty = false;
    draw(now);
    E.idle = 0;
    E.raf = requestAnimationFrame(loop);
  } else if (E.idle++ < 4) E.raf = requestAnimationFrame(loop);
  else { E.frameT.length = 0; onIdle(); }
}
function draw(now) {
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
  E.R.render(E.scene, cam);
  placeLabels();
  if (E.lastDraw && !E.manual) {
    const dt = now - E.lastDraw;
    if (dt < 200) {
      E.frameT.push(dt);
      if (E.frameT.length > 40) E.frameT.shift();
      if (E.frameT.length === 40 && mean(E.frameT) > 38 && E.dpr > 1) { E.dpr = Math.max(1, E.dpr - 0.25); E.R.setPixelRatio(E.dpr); resize(); E.frameT.length = 0; }
    }
  }
  E.lastDraw = now;
}
function onIdle() { fitShadow(false); }
// keep the orbit target on the ground and the camera above it
function followTerrain() {
  if (!E.C) return;
  const t = E.ctl.target, cp = E.cam.position, [x0, z0, x1, z1] = E.C.bbox, m = 800;
  const cx = clamp(t.x, x0 - m, x1 + m), cz = clamp(t.z, z0 - m, z1 + m);
  if (cx !== t.x || cz !== t.z) { cp.x += cx - t.x; cp.z += cz - t.z; t.x = cx; t.z = cz; }
  const gy = hT(t.x, t.z);
  if (Math.abs(gy - t.y) > 0.01) { const dy = gy - t.y; t.y += dy; cp.y += dy; }
  const gc = hT(cp.x, cp.z) + 40;
  if (cp.y < gc) cp.y = gc;
}

// static shadow map, refitted to the view when the camera rests
function fitShadow(force) {
  if (!E.sun || !E.C) return;
  const t = E.ctl.target, d = E.cam.position.distanceTo(t), R = clamp(d * 0.9, 450, 30000);
  if (!force && E.sf && Math.abs(R - E.sf.R) / R < 0.22 && Math.hypot(t.x - E.sf.x, t.z - E.sf.z) < R * 0.22) return;
  E.sf = { R, x: t.x, z: t.z };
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
function viewShift(d, p, a) {
  const off = panelOffset(), fov = (E.cam.fov * Math.PI) / 180, mpp = (2 * d * Math.tan(fov / 2)) / E.H;
  const sx = ((off.l - off.r) / 2) * mpp, sy = (((off.b - off.t) / 2) * mpp) / Math.max(0.35, Math.cos(p));
  return { x: -sx * Math.cos(a) + sy * Math.sin(a), z: sx * Math.sin(a) + sy * Math.cos(a) };
}
function homeView(ms = 1400) {
  if (!E.C) return;
  const [x0, z0, x1, z1] = E.C.region.length ? ringsBBox(E.C.region.map(p => p[0])) : E.C.bbox;
  const p = isPhone() ? 0.8 : 0.9, a = E.C.meta.az != null ? E.C.meta.az : -0.32;
  const rot = Math.abs(Math.cos(a)) < 0.7 ? [z1 - z0, x1 - x0] : [x1 - x0, z1 - z0];
  const d = clamp(fitDist(rot[0], rot[1], p), 1200, 60000), sh = viewShift(d, p, a);
  flyTo({ x: (x0 + x1) / 2 + sh.x, z: (z0 + z1) / 2 + sh.z, d, p, a }, ms);
}
function flyDistrict(i, ms = 1200) {
  if (!E.zones || !E.zones[i]) return;
  const [x0, z0, x1, z1] = ringsBBox(E.zones[i].rings), cs = camState();
  const p = Math.min(cs.p, 0.95), d = clamp(fitDist(x1 - x0, z1 - z0, p), 700, 40000), sh = viewShift(d, p, cs.a);
  flyTo({ x: (x0 + x1) / 2 + sh.x, z: (z0 + z1) / 2 + sh.z, d, p, a: cs.a }, ms);
}
function orbit(on) {
  E.ctl.autoRotate = on;
  E.ctl.autoRotateSpeed = isPhone() ? 0.9 : 0.6;
  requestRender();
  return on;
}
function zoomBy(k) { const s = camState(); flyTo({ ...s, d: clamp(s.d * k, E.ctl.minDistance, E.ctl.maxDistance) }, 450); }
function tiltToggle() { const s = camState(); flyTo({ ...s, p: s.p > 0.35 ? 0.02 : 0.9 }, 700); }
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
  let down = null, hoverQ = null;
  el.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; requestRender(); });
  el.addEventListener('pointerup', e => {
    if (!down) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y), dt = performance.now() - down.t;
    down = null;
    if (moved < 7 && dt < 500) { const p = pickAt(e.clientX, e.clientY); onMapClick(p.i, p.g); }
  });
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
  el.addEventListener('wheel', () => requestRender(), { passive: true });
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
    return { el, i, x: d.cen[0], z: d.cen[1], y: hT(d.cen[0], d.cen[1]) + 30, w: 0, h: 0 };
  });
  fillLabels();
}
function fillLabels() {
  if (!CITY) return;
  E.labels.forEach(l => {
    const d = CITY.ds[l.i];
    if (!d) return;
    l.el.innerHTML = `<b>${esc(dl(d))}</b><span>${esc(lensFmt(S.lens, lensVal(S.lens, d)))}</span>`;
    l.el.classList.toggle('on', S.sel === l.i);
    l.el.setAttribute('aria-label', dn(d));
    l.w = 0;
  });
  requestRender();
}
const _v = new THREE.Vector3();
function placeLabels() {
  if (!E.labels.length || !CITY) return;
  const placed = [], W = E.W, H = E.H, off = panelOffset();
  const order = E.labels.slice().sort((a, b) => (b.i === S.sel) - (a.i === S.sel) || (CITY.ds[b.i] ? CITY.ds[b.i].area : 0) - (CITY.ds[a.i] ? CITY.ds[a.i].area : 0));
  const show = E.U.rise.value > 0.6;
  for (const l of order) {
    _v.set(l.x, l.y, l.z).project(E.cam);
    let vis = show && _v.z < 1 && _v.z > -1;
    const x = (_v.x * 0.5 + 0.5) * W, y = (-_v.y * 0.5 + 0.5) * H;
    if (!l.w) { l.w = l.el.offsetWidth || 90; l.h = l.el.offsetHeight || 34; }
    const r = [x - l.w / 2, y - l.h / 2, x + l.w / 2, y + l.h / 2];
    if (r[0] < off.l + 4 || r[2] > W - off.r - 4 || r[1] < off.t + 4 || r[3] > H - off.b - 4) vis = false;
    if (vis) for (const p of placed) if (r[0] < p[2] + 6 && r[2] > p[0] - 6 && r[1] < p[3] + 4 && r[3] > p[1] - 4) { vis = false; break; }
    if (vis) { placed.push(r); l.el.style.transform = `translate(${Math.round(r[0])}px,${Math.round(r[1])}px)`; }
    l.el.classList.toggle('hid', !vis);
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
  E.greenMeshes.forEach(m => { m.visible = !sat; });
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
