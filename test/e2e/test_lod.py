"""Level of detail on a phone: heat lens hides greenery, small pans keep the shadow map, uploaded zones rebuild
the chunks, phone quality tier, close tilted start view."""
import asyncio
from harness import async_playwright, open_app, draw_now, set_view, wait_rebuild, check, done


async def main():
    async with async_playwright() as p:
        b, ctx, page = await open_app(p, 'phone', 'almaty')
        await set_view(page, 'close')
        await page.evaluate('UT.setLens("lst")')
        await draw_now(page)
        check(await page.evaluate('UT.E.U.greenOn ? UT.E.U.greenOn.value : null') == 0, 'greenery off in the heat lens')
        check(await page.evaluate('UT.maxFlatLevel ? UT.maxFlatLevel() : null') == 2, 'flat layers capped at the water level')
        await page.evaluate('UT.setLens("idx")')
        await set_view(page, 'start')
        s0 = await page.evaluate('UT.E.stat ? UT.E.stat.shadow : null')
        await page.evaluate('UT.panBy && UT.panBy(30, 0)')
        await page.evaluate('UT.step(16, 40)')
        s1 = await page.evaluate('UT.E.stat ? UT.E.stat.shadow : null')
        check(s0 is not None and s1 == s0, f'a small pan keeps the shadow map ({s0} → {s1})')
        check(await page.evaluate('UT.E.tier') == 'mid' and await page.evaluate('UT.E.dpr') <= 1.5, 'phone runs the middle quality tier')
        st = await page.evaluate('UT.camState ? UT.camState() : null')
        check(st is not None and abs(st['p'] - 0.95) < 0.03 and st['d'] < 25000, f'phone start view is close and tilted {st}')
        await page.evaluate('UT.testZonesFile && UT.handleFile(UT.testZonesFile())')
        await wait_rebuild(page)
        check(await page.evaluate('UT.E.zones.length') == 2, 'two uploaded zones')
        check(await page.evaluate('UT.E.chunks ? UT.E.chunks.size : 0') > 0, 'chunks rebuilt for the zones')
        await b.close()
    done()

asyncio.run(main())
