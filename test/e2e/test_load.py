"""Loading: no long main-thread task while Almaty loads; switching cities while chunks are still being built
leaves exactly what a clean load of the last city has."""
import asyncio
from harness import async_playwright, open_app, wait_city, check, done

COUNT = '({ meshes: UT.E.city.children.length, chunks: UT.E.chunks.size, blocks: UT.E.blocks.length })'



async def main():
    async with async_playwright() as p:
        b, ctx, page = await open_app(p, 'phone', 'astana')
        await page.evaluate('window.__perf.long.length = 0')
        await page.evaluate("UT.switchCity('almaty')")
        await wait_city(page, 'almaty')
        lt = await page.evaluate('window.__perf.long')
        worst = max([d for _, d in lt] or [0])
        check(worst <= 120, f'longest main-thread task while loading Almaty: {worst} ms (≤ 120); all: {sorted(d for _, d in lt)[-8:]}')
        # a clean load of Karaganda: the reference
        await page.evaluate("UT.switchCity('karaganda'); 0")
        await wait_city(page, 'karaganda')
        ref = await page.evaluate(COUNT)
        # switch to Astana and, while its chunks are still being built, back to Karaganda
        await page.evaluate("UT.switchCity('astana'); 0")
        mid = False
        for _ in range(2400):
            if await page.evaluate("!!(UT.E.C && UT.E.C.meta.id === 'astana' && UT.E.chunks && UT.E.chunks.size > 0 && !UT.E.built)"):
                mid = True
                break
            await page.wait_for_timeout(25)
        check(mid, 'Astana was still building its chunks when the next switch came')
        await page.evaluate("UT.switchCity('karaganda'); 0")
        await wait_city(page, 'karaganda')
        await page.wait_for_timeout(2000)
        got = await page.evaluate(COUNT)
        check(await page.evaluate('UT.E.scene.children.filter(o => o.userData.city).length') == 1, 'one city group on the scene')
        check(await page.evaluate('UT.E.C.meta.id') == 'karaganda', 'the last requested city wins')
        check(got == ref, f'nothing left over from Astana: {got}, clean load {ref}')
        await b.close()
    done()

asyncio.run(main())
