"""Loading: no long main-thread task while Almaty loads; switching cities mid-load leaves only the last city."""
import asyncio
from harness import async_playwright, open_app, wait_city, check, done


async def main():
    async with async_playwright() as p:
        b, ctx, page = await open_app(p, 'phone', 'astana')
        await page.evaluate('window.__perf.long.length = 0')
        await page.evaluate("UT.switchCity('almaty')")
        await wait_city(page, 'almaty')
        lt = await page.evaluate('window.__perf.long')
        worst = max([d for _, d in lt] or [0])
        check(worst <= 120, f'longest main-thread task while loading Almaty: {worst} ms (≤ 120); all: {sorted(d for _, d in lt)[-8:]}')
        # start two switches without waiting for them: the second must win
        await page.evaluate("UT.switchCity('astana'); 0")
        await page.wait_for_timeout(150)
        await page.evaluate("UT.switchCity('karaganda'); 0")
        await wait_city(page, 'karaganda')
        await page.wait_for_timeout(2000)
        check(await page.evaluate('UT.E.scene.children.filter(o => o.userData.city).length') == 1, 'one city group on the scene')
        check(await page.evaluate('UT.E.C.meta.id') == 'karaganda', 'the last requested city wins')
        await b.close()
    done()

asyncio.run(main())
