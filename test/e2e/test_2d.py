"""A browser without 3D (the 2D map): the presentation shows its card, moves on by itself, and Esc returns to the map."""
import asyncio
from harness import async_playwright, open_app, check, done, shot, LOGS

STATE = r"""(() => { const top = getComputedStyle(document.querySelector('#top'));
  return { on: document.body.classList.contains('show-on'), hidden: document.querySelector('#show').hidden,
    title: ((document.querySelector('#show h1') || {}).textContent || '').trim(), stop: !!document.querySelector('#show [data-act=showstop]'),
    top: top.display !== 'none' && top.visibility !== 'hidden' }; })()"""


async def main():
    async with async_playwright() as p:
        b, ctx, page = await open_app(p, 'desktop', 'almaty', webgl=False)
        check(await page.evaluate('UT.E.ok') is False, 'the app runs without 3D')
        await page.click('#bShow')
        await page.wait_for_timeout(300)
        st = await page.evaluate(STATE)
        await shot(page, 'show_2d')
        check(st['on'] and st['title'] != '' and st['stop'], f"the presentation shows its card and an exit button {st}")
        await page.wait_for_timeout(8600)
        n = await page.evaluate('UT.showState().n')
        check(n == 1, f'the presentation moves on after 8 s (step {n})')
        await page.keyboard.press('Escape')
        await page.wait_for_timeout(300)
        st = await page.evaluate(STATE)
        check(not st['on'] and st['hidden'] and st['top'], f'Esc returns to the map {st}')
        errs = [l for l in LOGS if l.startswith('[pageerror]')]
        check(not errs, f'no script errors {errs[:2]}')
        await b.close()
    done()

asyncio.run(main())
