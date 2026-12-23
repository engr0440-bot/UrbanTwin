"""Map-style gestures: pinch only zooms, twist rotates, two-finger drag tilts, labels do not block gestures,
double tap zooms in, one finger pans; wheel notch ×1.3; zoom limits keep the camera above the mountains."""
import asyncio, math
from harness import (async_playwright, open_app, set_view, check, done, cam, adiff,
                     pinch, twist, two_drag, one_drag, double_tap, label_center)


async def main():
    async with async_playwright() as p:
        b, ctx, page = await open_app(p, 'phone', 'almaty')
        cdp = await ctx.new_cdp_session(page)
        await set_view(page, 'start')
        s0 = await cam(page)
        await pinch(page, cdp, c=(195, 420), r0=60, r1=150, drift=(40, 30))
        s1 = await cam(page)
        check(s1['d'] <= s0['d'] * 0.7 and abs(s1['p'] - s0['p']) < 1 and abs(adiff(s1['a'], s0['a'])) < 1,
              f"pinch only zooms: d {s0['d']:.0f}→{s1['d']:.0f}, tilt {s0['p']:.1f}→{s1['p']:.1f}, turn {adiff(s1['a'], s0['a']):.1f}")
        # real fingers turn a little while they pinch: that must not turn the map
        await pinch(page, cdp, c=(195, 420), r0=150, r1=60, wobble=8)
        s1w = await cam(page)
        check(s1w['d'] >= s1['d'] * 1.4 and abs(adiff(s1w['a'], s1['a'])) < 1,
              f"a pinch with an 8° finger wobble only zooms: d ×{s1w['d'] / s1['d']:.2f}, turn {adiff(s1w['a'], s1['a']):.1f}°")
        s1 = s1w
        # a deliberate twist turns the map once the fingers have turned 12°: 30° of twist → about 18°
        await twist(page, cdp, c=(195, 420), r=90, deg=30)
        s2 = await cam(page)
        check(abs(abs(adiff(s2['a'], s1['a'])) - 18) < 3 and abs(s2['d'] / s1['d'] - 1) < 0.05,
              f"twist rotates past the 12° dead zone: turn {adiff(s2['a'], s1['a']):.1f}° for 30°, d ×{s2['d'] / s1['d']:.3f}")
        await two_drag(page, cdp, c=(195, 500), dy=-100)
        s3 = await cam(page)
        check(s3['p'] - s2['p'] > 5 and abs(s3['d'] / s2['d'] - 1) < 0.05, f"two-finger drag tilts: {s2['p']:.1f}→{s3['p']:.1f}°, d ×{s3['d'] / s2['d']:.3f}")
        lb = await label_center(page)
        check(lb is not None, 'a district label is on screen')
        await pinch(page, cdp, c=tuple(lb or (195, 420)), r0=40, r1=110)
        s4 = await cam(page)
        check(s4['d'] < s3['d'] * 0.8, f"pinch started on a label works: d ×{s4['d'] / s3['d']:.2f}")
        await double_tap(page, cdp, (195, 420))
        s5 = await cam(page)
        check(abs(s5['d'] / s4['d'] - 0.5) < 0.05, f"double tap zooms ×2: d ×{s5['d'] / s4['d']:.3f}")
        await one_drag(page, cdp, (195, 420), (195, 520))
        s6 = await cam(page)
        check(math.hypot(s6['x'] - s5['x'], s6['z'] - s5['z']) > 1 and abs(s6['p'] - s5['p']) < 0.1, 'one finger pans without tilting')
        await b.close()

        b, ctx, page = await open_app(p, 'desktop', 'almaty')
        d0 = (await cam(page))['d']
        await page.mouse.move(720, 450)
        await page.mouse.wheel(0, -100)
        await page.evaluate('UT.step(16, 20)')
        d1 = (await cam(page))['d']
        check(abs(d1 / d0 - 1 / 1.3) < 0.02, f'wheel notch zooms ×1.3: d ×{d1 / d0:.3f}')
        await set_view(page, 'mountain')
        for _ in range(80):
            await page.mouse.wheel(0, -100); await page.evaluate('UT.step(16, 2)')
        await page.evaluate('UT.step(16, 20)')
        c = await cam(page)
        check(c['d'] >= 180 - 0.01 and c['y'] >= c['ground'] + 15 - 0.01, f"zoom-in limit stays above the mountains: d {c['d']:.1f}, clearance {c['y'] - c['ground']:.1f}")
        for _ in range(80):
            await page.mouse.wheel(0, 100); await page.evaluate('UT.step(16, 2)')
        await page.evaluate('UT.step(16, 20)')
        c = await cam(page)
        # fingers and the wheel go a little farther out than the view of the whole city
        home, most = await page.evaluate('[UT.E.home.d, UT.E.ctl.maxDistance]')
        check(home * 1.05 <= most <= max(75000, home * 1.2), f'the limit follows the size of the city: {home:.0f} → {most:.0f}')
        check(abs(c['d'] - most) < 1 and c['p'] <= 57.5 and all(math.isfinite(v) for v in c.values()), f"zoom-out and tilt limits: d {c['d']:.0f}, tilt {c['p']:.1f}")
        await b.close()
    done()

asyncio.run(main())
