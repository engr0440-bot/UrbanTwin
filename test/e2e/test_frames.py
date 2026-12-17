"""Frames on the app's own clock: one draw per frame while the map moves by itself; the quality tier drops only
for slow frames of a moving map — not for redraws a background build asks for, nor while a city loads."""
import asyncio, time
from harness import async_playwright, open_app, check, done

# draws per frame while the map turns by itself (as during wheel smoothing, inertia or the fly-around)
LOOP = r"""new Promise(res => {
  const E = UT.E; let draws = 0, ticks = 0;
  E.R.render = () => { draws++; };
  const tick = () => { if (++ticks < 10) requestAnimationFrame(tick); else { E.ctl.autoRotate = false; res({ draws, ticks }); } };
  E.ctl.autoRotate = true; E.ctl.emit('change'); requestAnimationFrame(tick);
})"""
# a background build asks for a redraw every 40 ms (as chunk batches land) for 2 s; drawing costs nothing
BUILD = r"""new Promise(res => {
  const E = UT.E; E.R.render = () => {}; E.tier = 'high';
  const h = setInterval(() => E.ctl.emit('change'), 40);
  setTimeout(() => { clearInterval(h); res(E.tier); }, 2000);
})"""


async def wait_ready(page, city, timeout=300):
    t0 = time.time()
    while time.time() - t0 < timeout:
        if await page.evaluate(f"UT.S.city === '{city}' && UT.ready()"):
            return
        await page.wait_for_timeout(100)
    raise TimeoutError(f'city {city} not ready after {timeout}s')


async def main():
    async with async_playwright() as p:
        b, ctx, page = await open_app(p, 'desktop', 'almaty', manual=False)
        r = await page.evaluate(LOOP)
        check(r['draws'] <= r['ticks'] + 2, f"one draw per frame while the map turns by itself: {r['draws']} draws in {r['ticks']} frames")
        await page.wait_for_timeout(500)
        tier = await page.evaluate(BUILD)
        check(tier == 'high', f'redraws asked for by a background build keep the quality tier: {tier}')
        # a whole city load, with drawing costing nothing
        await page.evaluate("UT.E.R.render = () => {}; UT.E.tier = 'high'; UT.switchCity('astana'); 0")
        await wait_ready(page, 'astana')
        await page.wait_for_timeout(3000)
        tier = await page.evaluate('UT.E.tier')
        check(tier == 'high', f'loading Astana keeps the quality tier: {tier}')
        # frames that really take 40 ms while the map turns do lower it
        await page.evaluate("""UT.E.R.render = () => { const t = performance.now(); while (performance.now() - t < 40); };
          UT.E.ctl.autoRotate = true; UT.E.ctl.autoRotateSpeed = 0.5; UT.E.ctl.emit('change'); 0""")
        await page.wait_for_timeout(2500)
        tier = await page.evaluate('UT.E.tier')
        await page.evaluate('UT.E.ctl.autoRotate = false; 0')
        check(tier != 'high', f'slow frames while the map turns lower the tier: high → {tier}')
        await b.close()
    done()

asyncio.run(main())
