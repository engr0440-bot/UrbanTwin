"""Search: type a street, press Enter, the camera flies over it and the street is highlighted for 6 s."""
import asyncio
from harness import async_playwright, open_app, wait_rebuild, check, done, shot


async def main():
    async with async_playwright() as p:
        b, ctx, page = await open_app(p, 'phone', 'almaty')
        await page.click('#bSearch')
        await page.keyboard.type('абая')
        await page.wait_for_timeout(300)
        await shot(page, 'search_results')
        await page.keyboard.press('Enter')
        for _ in range(100):
            if await page.evaluate('!!UT.lastPick'): break
            await page.wait_for_timeout(100)
        await page.evaluate('UT.step(16, 120)')
        pick = await page.evaluate('UT.lastPick && { t: UT.lastPick.t, name: UT.lastPick.name }')
        check(bool(pick) and pick['t'] == 's' and 'Абая' in pick['name'], f'Enter picks the street {pick}')
        check(await page.evaluate('UT.camInBox(UT.lastPick.bb, 200)'), 'camera over the street')
        check(await page.evaluate('!!UT.E.hl'), 'street highlighted')
        await shot(page, 'search_street')
        await page.evaluate('UT.step(100, 70)')
        check(await page.evaluate('!UT.E.hl'), 'highlight gone after 6 s')
        res = await page.evaluate("UT.search('бостандык').map(e => e.t)")
        check(len(res) > 0 and res[0] == 'd', f'districts first {res[:3]}')
        await page.evaluate('UT.handleFile(UT.testZonesFile())')
        await wait_rebuild(page)
        res = await page.evaluate("UT.search('запад').map(e => ({ t: e.t, name: e.name }))")
        check(len(res) > 0 and res[0]['t'] == 'd' and res[0]['name'] == 'Запад', f'after uploading zones search finds them {res[:2]}')
        await b.close()
    done()

asyncio.run(main())
