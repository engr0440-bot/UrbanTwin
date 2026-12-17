"""Layout: one-row header, all five lenses visible, one-line sheet peek, map buttons hidden under the sheet,
labels below the header with readable index numbers, 13 px legend; landscape phone; collapsible laptop panel."""
import asyncio
from harness import async_playwright, open_app, draw_now, set_view, check, done, shot

JS = r"""
(() => {
  const R = e => { const r = e.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height }; };
  const lum = c => { const m = c.match(/\d+(\.\d+)?/g).map(Number); const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(m[0]) + 0.7152 * f(m[1]) + 0.0722 * f(m[2]); };
  const con = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const top = R(document.querySelector('#top')), panel = R(document.querySelector('#panel'));
  return {
    vw: innerWidth, vh: innerHeight, top,
    lens: [...document.querySelectorAll('#lens [role=tab]')].map(R),
    lensScroll: (() => { const s = document.querySelector('#lens .seg'); return s ? s.scrollWidth - s.clientWidth : 0; })(),
    panelVisible: innerHeight - panel.top, panelWidth: panel.width,
    labels: [...document.querySelectorAll('.lb:not(.hid)')].map(l => ({ ...R(l), con: l.querySelector('span') ? con(getComputedStyle(l.querySelector('span')).color, l.classList.contains('on') ? 'rgb(18,26,33)' : 'rgb(255,255,255)') : 21 })),
    legend: (() => { const l = [...document.querySelectorAll('.lg')].find(e => e.offsetParent); return l ? parseFloat(getComputedStyle(l).fontSize) : 0; })(),
    north: !!document.querySelector('#mapbtns [data-act=north]'),
    mapbtns: getComputedStyle(document.querySelector('#mapbtns')).visibility,
    panelMin: document.body.classList.contains('panel-min'), panelRect: panel,
    lgRight: (() => { const l = document.querySelector('#lens .lg'); return l && l.offsetParent ? l.getBoundingClientRect().right : 0; })(),
    pbody: (() => { const e = document.querySelector('#pbody'); return e && getComputedStyle(e).display !== 'none' ? e.getBoundingClientRect().height : 0; })()
  };
})()
"""


async def main():
    async with async_playwright() as p:
        b, ctx, page = await open_app(p, 'phone', 'almaty')
        await set_view(page, 'start')
        L = await page.evaluate(JS)
        await shot(page, 'layout_phone')
        check(L['top']['height'] <= 64, f"one-row header: {L['top']['height']:.0f} px")
        check(len(L['lens']) == 5 and L['lensScroll'] <= 1 and all(r['left'] >= 0 and r['right'] <= L['vw'] and r['width'] >= 60 for r in L['lens']),
              f"all five lenses visible: {[round(r['width']) for r in L['lens']]}")
        check(L['panelVisible'] <= 96, f"sheet peek is one row: {L['panelVisible']:.0f} px")
        check(len(L['labels']) > 0 and all(l['top'] >= L['top']['bottom'] for l in L['labels']), 'district labels stay below the header')
        check(all(l['con'] >= 4.5 for l in L['labels']), f"label numbers readable: {[round(l['con'], 1) for l in L['labels']]}")
        check(L['legend'] >= 13, f"legend {L['legend']} px")
        check(L['north'], 'north button on the phone')
        await page.evaluate("UT.setSheet('half')")
        await page.wait_for_timeout(400)
        check((await page.evaluate(JS))['mapbtns'] == 'hidden', 'map buttons hide when the sheet is up')
        await page.evaluate("UT.setSheet('peek')")
        await page.set_viewport_size({'width': 844, 'height': 390})
        await page.wait_for_timeout(400)
        await set_view(page, 'start')
        L = await page.evaluate(JS)
        await shot(page, 'layout_landscape')
        check(L['top']['height'] <= 64 and L['top']['right'] <= L['vw'], 'landscape: header fits')
        check(len(L['lens']) == 5 and L['lensScroll'] <= 1 and all(r['left'] >= 0 and r['right'] <= L['vw'] and r['bottom'] <= L['vh'] for r in L['lens']),
              f"landscape: all five lenses visible (overflow {L['lensScroll']} px, right edge {max(r['right'] for r in L['lens']):.0f} of {L['vw']})")
        m = await draw_now(page)
        check(m['tris'] <= 900_000 and m['calls'] <= 250, f'landscape: budget {m}')
        await page.evaluate('UT.selectD(0)')
        await page.evaluate('UT.step(16, 90)')
        await page.wait_for_timeout(400)
        L = await page.evaluate(JS)
        await shot(page, 'layout_landscape_district')
        check(not L['panelMin'] and L['pbody'] > 100, f"landscape: a picked district opens its card (folded {L['panelMin']}, card {L['pbody']:.0f} px)")
        # every lens has its own legend width: all five must fit beside the card
        for k in ['idx', 'pm', 'lst', 'green', 'transit']:
            await page.evaluate(f'UT.setLens({k!r})')
            await page.wait_for_timeout(150)
            L = await page.evaluate(JS)
            P = L['panelRect']
            check(len(L['lens']) == 5 and L['lensScroll'] <= 1 and all(r['left'] >= P['right'] and r['right'] <= L['vw'] - 56 and r['bottom'] <= L['vh'] for r in L['lens']) and L['lgRight'] <= L['vw'] - 56,
                  f"landscape, card open, lens {k}: lenses and legend fit beside it (overflow {L['lensScroll']} px, lens x {min(r['left'] for r in L['lens']):.0f}–{max(r['right'] for r in L['lens']):.0f}, legend to {L['lgRight']:.0f}, panel right {P['right']:.0f}, width {L['vw']})")
        await page.evaluate("UT.setLens('idx')")
        await b.close()

        b, ctx, page = await open_app(p, 'desktop', 'almaty')
        L = await page.evaluate(JS)
        check(L['north'], 'north button on the laptop')
        check(len(L['lens']) == 5 and L['legend'] >= 13, 'laptop: lenses and legend')
        await page.click('[data-act=panel]')
        await page.wait_for_timeout(400)
        L = await page.evaluate(JS)
        await shot(page, 'layout_desktop_min')
        check(L['panelMin'] and L['panelWidth'] <= 72, f"panel collapses to a rail: {L['panelWidth']:.0f} px")
        await b.close()
    done()

asyncio.run(main())
