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
        # the owner asked for the whole city on opening, north up (it used to open close in on the centre)
        st = await page.evaluate('UT.camState ? UT.camState() : null')
        out = await page.evaluate('''(() => { const W = innerWidth, top = document.querySelector('#top').getBoundingClientRect().bottom, low = document.querySelector('#lens').getBoundingClientRect().top;
          return UT.CITY.ds.map(d => { const v = new THREE.Vector3(d.cen[0], UT.hT(d.cen[0], d.cen[1]), d.cen[1]).project(UT.E.cam); return [(v.x * 0.5 + 0.5) * W, (-v.y * 0.5 + 0.5) * innerHeight]; })
            .filter(([x, y]) => x < 0 || x > W || y < top || y > low).map(p => p.map(Math.round)); })()''')
        check(st is not None and abs(st['a']) < 0.02 and not out, f'phone start view shows the whole city, north up {st}, outside: {out}')
        await page.evaluate('UT.testZonesFile && UT.handleFile(UT.testZonesFile())')
        await wait_rebuild(page)
        check(await page.evaluate('UT.E.zones.length') == 2, 'two uploaded zones')
        check(await page.evaluate('UT.E.chunks ? UT.E.chunks.size : 0') > 0, 'chunks rebuilt for the zones')
        await b.close()
    done()

asyncio.run(main())
