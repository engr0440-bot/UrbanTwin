// UrbanTwin browser tests: shared helpers for e2e.cjs and snap.cjs.
// Needs Playwright for Node and a local server in the repository root:
//   node build.mjs --root && python3 -m http.server 8765 --bind 127.0.0.1
// UT_URL points the tests at another address. Only Oskemen data is used; other cities answer 404.
const { chromium, devices } = require('playwright');
const BASE = process.env.UT_URL || 'http://127.0.0.1:8765/index.html';
const OTHER = /data\/(astana|almaty|shymkent|karaganda|aktobe|atyrau)(_names|_sat|_dem)?\.(json|png|webp)$/;
const tests = [];
// one current reading per requested city, in the shape the Open-Meteo API returns for several coordinates; when asked,
// also the week ahead (daily values) and hourly PM2.5 from today on (UTC+5, Kazakhstan's time)
const METEO = u => {
  const sp = new URL(u).searchParams, n = (sp.get('latitude') || '').split(',').length;
  const air = /air-quality/.test(u), t0 = Date.now() + 5 * 36e5, day = k => new Date(t0 + k * 864e5).toISOString().slice(0, 10);
  const days = Array.from({ length: 7 }, (_, k) => day(k));
  return Array.from({ length: n }, () => {
    const r = { current: air ? { time: day(0) + 'T14:00', pm2_5: 41.6, us_aqi: 115 } : { time: day(0) + 'T14:00', temperature_2m: -7.4, wind_speed_10m: 3.2, wind_direction_10m: 290 } };
    if (!air && sp.get('daily')) r.daily = { time: days, temperature_2m_max: days.map(() => -5.4), temperature_2m_min: days.map(() => -12.2), precipitation_sum: days.map(() => 6.1), wind_speed_10m_max: days.map(() => 8.3), uv_index_max: days.map(() => 0.9), weather_code: days.map(() => 73) };
    if (air && sp.get('hourly')) r.hourly = { time: days.slice(0, 5).flatMap(d => [d + 'T06:00', d + 'T09:00']), pm2_5: days.slice(0, 5).flatMap(() => [31.5, 48.7]) };
    return r;
  });
};
const test = (name, fn) => tests.push({ name, fn });
const sleep = ms => new Promise(r => setTimeout(r, ms));
function assert(c, msg) { if (!c) throw new Error(msg || 'assertion failed'); }
function eq(a, b, msg) { const x = JSON.stringify(a), y = JSON.stringify(b); if (x !== y) throw new Error(`${msg || 'not equal'}: got ${x}, want ${y}`); }
const inter = (a, b, pad = 0) => a.x < b.x + b.width - pad && b.x < a.x + a.width - pad && a.y < b.y + b.height - pad && b.y < a.y + a.height - pad;
const inside = (a, b, tol = 1) => a.x >= b.x - tol && a.y >= b.y - tol && a.x + a.width <= b.x + b.width + tol && a.y + a.height <= b.y + b.height + tol;

const B = { browser: null };
async function launch() { B.browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); return B.browser; }
// the full Chromium build, for the few tests that need what the light headless build lacks (notifications)
async function fullBrowser() {
  if (!B.full) B.full = await chromium.launch({ channel: 'chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  return B.full;
}
async function open(o = {}) {
  const browser = o.full ? await fullBrowser() : B.browser;
  o = { claude: 'fake', webSearch: true, tts: true, ui: true, hot: null, hash: '', mobile: false, reducedMotion: false, intro: false, first: false, tour: false,
    sampleReply: null, sampleError: null, ttsMs: 300, lang: 'ru', viewport: null, perms: false, meteo: false, ...o };
  // o.touch: a phone or tablet of the given viewport (touch, mobile layout rules), o.dpr: its pixel ratio
  // o.locale: the browser's language (navigator.language), as a person's own browser settings would give it
  // o.sw: let the app's service worker run (blocked otherwise: it would answer requests the test routes)
  const sw = o.sw ? 'allow' : 'block';
  // o.ua: the browser the page believes it runs in
  const ctx = await browser.newContext({ ...(o.mobile ? { ...devices['iPhone 13'], locale: o.locale, serviceWorkers: sw }
    : { viewport: o.viewport || { width: 1440, height: 900 }, deviceScaleFactor: o.dpr || 1, isMobile: !!o.touch, hasTouch: !!o.touch, locale: o.locale, serviceWorkers: sw }), ...(o.ua ? { userAgent: o.ua } : {}) });
  if (o.perms) await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(BASE).origin });
  const page = await ctx.newPage();
  if (o.reducedMotion) await page.emulateMedia({ reducedMotion: 'reduce' });
  const errors = [], requests = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/GL_|WebGL|GPU|Failed to load resource|open-meteo/i.test(m.text())) errors.push('console: ' + m.text()); });
  page.on('request', r => requests.push(r.url()));
  // o.cities: serve every city's data; otherwise only the default city's, which keeps the runs short
  if (!o.cities) await page.route(OTHER, r => r.fulfill({ status: 404, body: '' }));
  // o.block: URLs that answer 404, as from a server or browser without them
  if (o.block) await page.route(o.block, r => r.fulfill({ status: 404, body: '' }));
  // o.hang: URLs that never answer, as on a stalled network
  if (o.hang) await page.route(o.hang, () => {});
  // Open-Meteo: a fixed answer when asked (o.meteo), otherwise unreachable, as inside Claude
  await page.route(/open-meteo\.com\//, r => (o.meteo ? r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(METEO(r.request().url())) }) : r.abort()));
  // o.lang: null leaves the language unsaved, as on a first visit, so the app picks it from the browser
  // o.offer: this person has not yet closed the phone's offer to install the app
  const prefs = { city: 'oskemen', lens: 'idx', offered: !o.offer };
  if (o.lang) prefs.lang = o.lang;
  if (!o.first) prefs.role = 'skip';
  await ctx.addInitScript(cfg => {
    try { localStorage.setItem('urbantwin2.prefs', JSON.stringify(cfg.prefs)); } catch (e) { /* none */ }
    if (!cfg.intro) window.__UT_NOINTRO = 1;
    if (!cfg.tour) window.__UT_NOTOUR = 1;
    window.__calls = { sample: [], speak: [], tts: [], share: [] };
    if (cfg.claude !== 'fake') return;
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const sample = async (input, opts = {}) => {
      window.__calls.sample.push({ input: typeof input === 'string' ? input : JSON.stringify(input), opts: { webSearch: !!opts.webSearch, tools: (opts.tools || []).map(t => t.name), modelTier: opts.modelTier } });
      await wait(150);
      if (cfg.sampleError) throw { code: cfg.sampleError, message: cfg.sampleError };
      const r = cfg.sampleReply || { text: '{"pm25":38.2,"aqi":107,"time":"14:00","station":"Test station","note":"Above the WHO 24-hour guideline."}', sources: [{ url: 'https://a.example/x', title: 'Source A' }, { url: 'http://b.example/y', title: 'Source B' }] };
      if (opts.onText) opts.onText({ text: r.text, delta: r.text });
      return { text: r.text, truncated: false, sources: r.sources || [] };
    };
    sample.limits = async () => ({ webSearch: !!cfg.webSearch, images: false });
    let pend = null, stateCb = null;
    const tts = cfg.tts ? {
      speak(text, opts) {
        window.__calls.speak.push({ text: Array.isArray(text) ? text.map(l => l.text).join(' ') : String(text), opts: opts || {} });
        if (pend) { pend.rej({ code: 'replaced' }); pend = null; }
        stateCb && stateCb({ state: 'speaking' });
        return new Promise((res, rej) => {
          const me = { res, rej };
          pend = me;
          setTimeout(() => { if (pend === me) { pend = null; stateCb && stateCb({ state: 'idle', reason: 'completed' }); res(); } }, cfg.ttsMs);
        });
      },
      stop() { window.__calls.tts.push('stop'); if (pend) { pend.rej({ code: 'stopped' }); pend = null; } stateCb && stateCb({ state: 'idle', reason: 'viewer_stopped' }); },
      pause() { window.__calls.tts.push('pause'); },
      resume() { window.__calls.tts.push('resume'); },
      onState(cb) { stateCb = cb; return () => { stateCb = null; }; },
      onLine() { return () => {}; }, onPosition() { return () => {}; }, setRate() {}, add() { return Promise.resolve(); }
    } : null;
    const ui = cfg.ui ? { share: async ({ change }) => { setTimeout(() => change && change({ open: false }), 0); return { set: s => window.__calls.share.push(s) }; } } : null;
    const caps = { sample, tts, ui, downloads: null };
    window.claude = { use: async name => (name in caps ? caps[name] : null) };
    if (cfg.hot) window.claude.hot = { data: cfg.hot, ready(cb) { setTimeout(() => cb(cfg.hot), 0); }, snapshot() {} };
  }, { prefs, intro: o.intro, tour: o.tour, claude: o.claude, webSearch: o.webSearch, tts: o.tts, ui: o.ui, hot: o.hot, sampleReply: o.sampleReply, sampleError: o.sampleError, ttsMs: o.ttsMs });
  // o.init: a script run before the page's own, e.g. to take a browser feature away
  if (o.init) await ctx.addInitScript(o.init);
  await page.goto(BASE + (o.hash || ''), { waitUntil: 'load' });
  const calls = () => page.evaluate(() => window.__calls);
  return { page, ctx, errors, requests, calls };
}
async function ready(page) {
  await page.waitForFunction(() => window.UT && window.UT.ready && window.UT.ready(), null, { timeout: 120000 });
}
const box = (page, sel) => page.$eval(sel, el => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; });
const boxes = (page, sel) => page.$$eval(sel, els => els.map(el => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; }));

module.exports = { tests, test, launch, B, BASE, open, ready, assert, eq, inter, inside, box, boxes, sleep };

