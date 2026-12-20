"""Shared e2e harness: headless Chrome (SwiftShader), the built app from http://localhost:8765, manual frame clock."""
import json, os, sys, time
from playwright.async_api import async_playwright  # noqa: F401  (re-exported for tests)

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SHOTS = os.path.join(ROOT, 'test', 'shots')
URL = 'http://localhost:8765/index.html'
ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox']
KINDS = {
    'phone': dict(viewport={'width': 390, 'height': 844}, device_scale_factor=3, is_mobile=True, has_touch=True),
    'desktop': dict(viewport={'width': 1440, 'height': 900}, device_scale_factor=1),
}
PERF = r"""
window.__UT_NOTOUR = 1;
window.__perf = { long: [] };
try { new PerformanceObserver(l => { for (const e of l.getEntries()) __perf.long.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ type: 'longtask', buffered: true }); } catch (e) {}
"""
INIT = 'window.__UT_MANUAL = true;\n' + PERF
# a browser without 3D: every WebGL context request fails
NO_GL = r"""
(() => { const gc = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (t, ...a) { return /webgl/i.test(String(t)) ? null : gc.call(this, t, ...a); }; })();
"""
FAILS, LOGS = [], []
os.makedirs(SHOTS, exist_ok=True)


def check(cond, msg):
    print(('PASS ' if cond else 'FAIL ') + msg, flush=True)
    if not cond:
        FAILS.append(msg)


def done():
    errs = [l for l in LOGS if 'ERR_FAILED' not in l and 'fonts.g' not in l]
    if errs:
        print('page errors:\n' + '\n'.join(errs[:10]))
    print(f'{len(FAILS)} failed' if FAILS else 'all passed', flush=True)
    sys.exit(1 if FAILS else 0)


async def wait_city(page, city, timeout=300):
    t0 = time.time()
    js = f'!!(window.UT && UT.CITY && UT.S.city === {json.dumps(city)} && UT.ready())'
    while time.time() - t0 < timeout:
        if await page.evaluate(js):
            return True
        await page.evaluate('window.UT && UT.E.ok && UT.E.manual && UT.step(16, 2)')
        await page.wait_for_timeout(50)
    raise TimeoutError(f'city {city} not ready after {timeout}s')


async def wait_rebuild(page, timeout=300):
    await page.wait_for_timeout(100)
    await wait_city(page, await page.evaluate('UT.S.city'), timeout)


async def open_app(p, kind='phone', city='almaty', webgl=True, manual=True):
    """manual=False: the app boots itself and runs on its own clock; webgl=False: a browser without 3D."""
    b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=ARGS)
    ctx = await b.new_context(service_workers='block', **KINDS[kind])
    page = await ctx.new_page()
    await page.emulate_media(reduced_motion='reduce')
    page.on('console', lambda m: LOGS.append(f'[{m.type}] {m.text}') if m.type == 'error' else None)
    page.on('pageerror', lambda e: LOGS.append(f'[pageerror] {e}'))
    await page.add_init_script(INIT if manual else PERF)
    if not webgl:
        await page.add_init_script(NO_GL)
    await page.route('**/*', lambda r: r.continue_() if r.request.url.startswith('http://localhost') else r.abort())
    await page.goto(URL)
    if manual:
        await page.evaluate('window.__UT_BOOT(null)')
    t0 = time.time()
    while not await page.evaluate('!!(window.UT && UT.CITY)'):
        if time.time() - t0 > 300:
            raise TimeoutError('app did not boot')
        await page.wait_for_timeout(100)
    await wait_city(page, await page.evaluate('UT.S.city'))
    await page.evaluate("UT.chooseRole('skip')")
    if city != await page.evaluate('UT.S.city'):
        await page.evaluate(f'UT.switchCity({json.dumps(city)})')
        await wait_city(page, city)
    await page.evaluate('UT.E.ok && UT.E.manual && UT.step(16, 40)')
    return b, ctx, page


async def draw_now(page):
    return await page.evaluate('UT.drawNow()')


async def frame_ms(page, n=2):
    return await page.evaluate(f'UT.timeFrames({int(n)})')


async def set_view(page, name):
    await page.evaluate(f'UT.view({json.dumps(name)})')
    await page.evaluate('UT.step(16, 40)')


async def shot(page, name):
    await page.screenshot(path=os.path.join(SHOTS, name + '.png'))


# ---------------- touch and camera helpers (Chrome DevTools Protocol touch events) ----------------
async def cam(page):
    return await page.evaluate("""(() => { const s = UT.camState(), c = UT.E.cam.position;
      return { x: s.x, z: s.z, d: s.d, p: s.p * 180 / Math.PI, a: s.a * 180 / Math.PI, y: c.y, ground: UT.hT(c.x, c.z) }; })()""")


def adiff(a, b):
    """signed difference of two angles in degrees, in (-180, 180]"""
    return (a - b + 180) % 360 - 180


async def _touch(cdp, typ, pts):
    await cdp.send('Input.dispatchTouchEvent', {'type': typ, 'touchPoints': [{'x': x, 'y': y, 'id': i} for i, (x, y) in enumerate(pts)]})


async def _gesture(page, cdp, frames, settle=40):
    for k, pts in enumerate(frames):
        await _touch(cdp, 'touchStart' if k == 0 else 'touchMove', pts)
    await _touch(cdp, 'touchEnd', [])
    await page.evaluate(f'UT.step(16, {settle})')


async def pinch(page, cdp, c, r0, r1, drift=(0, 0), steps=12, wobble=0):
    """fingers spread from r0 to r1 px around c; wobble: the finger pair turns this many degrees, as real fingers do"""
    import math
    fr = []
    for k in range(steps + 1):
        t = k / steps; r = r0 + (r1 - r0) * t; cx = c[0] + drift[0] * t; cy = c[1] + drift[1] * t; th = math.radians(wobble) * t
        fr.append([(cx - r * math.cos(th), cy - r * math.sin(th)), (cx + r * math.cos(th), cy + r * math.sin(th))])
    await _gesture(page, cdp, fr)


async def twist(page, cdp, c, r, deg, steps=12):
    import math
    fr = []
    for k in range(steps + 1):
        th = math.radians(deg) * k / steps
        fr.append([(c[0] - r * math.cos(th), c[1] - r * math.sin(th)), (c[0] + r * math.cos(th), c[1] + r * math.sin(th))])
    await _gesture(page, cdp, fr)


async def two_drag(page, cdp, c, dy, steps=12):
    await _gesture(page, cdp, [[(c[0] - 60, c[1] + dy * k / steps), (c[0] + 60, c[1] + dy * k / steps)] for k in range(steps + 1)])


async def one_drag(page, cdp, a, b, steps=12):
    await _gesture(page, cdp, [[(a[0] + (b[0] - a[0]) * k / steps, a[1] + (b[1] - a[1]) * k / steps)] for k in range(steps + 1)])


async def double_tap(page, cdp, pt):
    for _ in range(2):
        await _touch(cdp, 'touchStart', [pt])
        await _touch(cdp, 'touchEnd', [])
    await page.evaluate('UT.step(16, 40)')


async def label_center(page):
    return await page.evaluate("""(() => { const l = [...document.querySelectorAll('.lb:not(.hid)')].find(e => { const r = e.getBoundingClientRect(); return r.top > 120 && r.bottom < innerHeight - 220; });
      if (!l) return null; const r = l.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()""")
