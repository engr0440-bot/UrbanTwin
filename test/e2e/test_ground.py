"""Ground texture for the far view: size, park coverage, empty outside, streets in the alpha channel."""
import asyncio
from harness import async_playwright, open_app, check, done


async def main():
    async with async_playwright() as p:
        b, ctx, page = await open_app(p, 'phone', 'almaty')
        g = await page.evaluate('UT.E.ground && {texel: UT.E.ground.texel, W: UT.E.ground.W, H: UT.E.ground.H}')
        check(bool(g) and max(g['W'], g['H']) == 2048 and 12 <= g['texel'] <= 20, f'ground size {g}')
        park = await page.evaluate('UT.groundAt(...UT.bigParkCentroid())')
        check(park is not None and park[1] >= 200, f'park coverage at the largest park {park}')
        far = await page.evaluate('UT.groundAt(UT.E.ground.bounds[0] - 1000, UT.E.ground.bounds[1] - 1000)')
        check(far == [0, 0, 0, 0], f'outside the texture is empty {far}')
        road = await page.evaluate('UT.groundAt(...UT.majorRoadMid())')
        check(road is not None and road[3] > 0, f'main road drawn in the alpha channel {road}')
        await b.close()
    done()

asyncio.run(main())
