"""Presentation mode: starts, steps to the most comfortable district, pauses, does not advance while paused, exits."""
import asyncio
from harness import async_playwright, open_app, check, done, shot


async def main():
    async with async_playwright() as p:
        b, ctx, page = await open_app(p, 'desktop', 'almaty')
        best = await page.evaluate('UT.CITY.ds.reduce((b, d) => d.idx > b.idx ? d : b).i')
        check(await page.evaluate("!document.querySelector('#bShow').hidden"), 'show button in the header')
        await page.evaluate('UT.startShow()')
        await page.evaluate('UT.step(16, 200)')
        check(await page.evaluate("document.body.classList.contains('show-on')"), 'show is on')
        await shot(page, 'show_intro')
        await page.keyboard.press('ArrowRight')
        await page.evaluate('UT.step(16, 200)')
        st = await page.evaluate('UT.showState()')
        check(st['n'] == 1 and await page.evaluate('UT.S.sel') == best, f'the most comfortable district comes first {st}')
        await shot(page, 'show_district')
        await page.keyboard.press('p')
        check((await page.evaluate('UT.showState()'))['paused'], 'P pauses')
        await page.evaluate('UT.step(100, 100)')
        check((await page.evaluate('UT.showState()'))['n'] == 1, 'paused: no auto-advance after 10 s')
        await page.keyboard.press('p')
        await page.evaluate('UT.step(100, 90)')
        check((await page.evaluate('UT.showState()'))['n'] == 2, 'resumed: advances after 8 s')
        await page.keyboard.press('Escape')
        check(not await page.evaluate("document.body.classList.contains('show-on')"), 'Esc exits')
        check(await page.evaluate("getComputedStyle(document.querySelector('#panel')).display") != 'none', 'panel is back after exit')
        await b.close()
    done()

asyncio.run(main())
