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
        # the map holds only what was in view when it was drawn: a turn or a tilt brings new chunks into view
        await page.evaluate('(() => { const s = UT.camState(); s.a += Math.PI; UT.E.ctl.apply(s); })()')
        await page.evaluate('UT.step(16, 40)')
        s2 = await page.evaluate('UT.E.stat.shadow')
        check(s2 == s1 + 1, f'turning the view refits the shadow map ({s1} → {s2})')
        await page.evaluate('(() => { const s = UT.camState(); s.p = Math.max(0.1, s.p - 0.6); UT.E.ctl.apply(s); })()')
        await page.evaluate('UT.step(16, 40)')
        s3 = await page.evaluate('UT.E.stat.shadow')
        check(s3 == s2 + 1, f'tilting the view refits the shadow map ({s2} → {s3})')
        await set_view(page, 'start')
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
