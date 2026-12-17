"""Rendering budget per view: triangles and draw calls on a phone and a laptop; phone overview frame time."""
import asyncio
from harness import async_playwright, open_app, wait_city, draw_now, frame_ms, set_view, check, done, shot

BUD = {'phone': {'home': 500_000, 'start': 900_000, 'mid': 900_000, 'close': 500_000, 'calls': 250},
       'desktop': {'home': 1_500_000, 'start': 1_500_000, 'mid': 1_500_000, 'close': 1_500_000, 'calls': 400}}


async def main():
    async with async_playwright() as p:
        for kind in ('phone', 'desktop'):
            b, ctx, page = await open_app(p, kind, 'almaty')
            for city in ('almaty', 'astana'):
                if city != 'almaty':
                    await page.evaluate(f"UT.switchCity('{city}')")
                    await wait_city(page, city)
                for v in ('home', 'start', 'mid', 'close'):
                    await set_view(page, v)
                    m = await draw_now(page)
                    check(m['tris'] <= BUD[kind][v], f'{kind} {city} {v}: {m["tris"]} tris (≤ {BUD[kind][v]})')
                    check(m['calls'] <= BUD[kind]['calls'], f'{kind} {city} {v}: {m["calls"]} calls (≤ {BUD[kind]["calls"]})')
                    await shot(page, f'budget_{kind}_{city}_{v}')
                if kind == 'phone' and city == 'almaty':
                    await set_view(page, 'home')
                    ms = await frame_ms(page)
                    check(ms <= 580, f'phone almaty overview frame {ms:.0f} ms (≤ 580, SwiftShader)')
            await b.close()
    done()

asyncio.run(main())
