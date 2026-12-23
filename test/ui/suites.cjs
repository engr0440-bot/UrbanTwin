const { test, ready, assert, eq } = require('./lib.cjs');

test('smoke: app boots with no page errors', async open => {
  const { page, errors } = await open();
  await ready(page);
  eq(await page.evaluate(() => window.UT.CITY.ds.length), 7, 'districts');
  eq(errors, [], 'page errors');
});

// ---------------- Task 2: ranking ----------------
const { inside, inter, box, boxes } = require('./lib.cjs');
async function openRank(open, o) {
  const env = await open(o);
  await ready(env.page);
  if (o && o.mobile) { await env.page.evaluate(() => UT.setSheet('half')); await env.page.waitForTimeout(450); }
  await env.page.click('[data-act="tab:rank"]');
  await env.page.waitForTimeout(700);
  return env;
}
test('rank: all 8 columns visible on desktop', async open => {
  const { page } = await openRank(open);
  const pr = await box(page, '#panel'), ths = await boxes(page, '.rank thead th');
  eq(ths.length, 8, 'header cells');
  ths.forEach((t, i) => assert(inside(t, pr), `th ${i} outside the panel: ${JSON.stringify(t)} vs ${JSON.stringify(pr)}`));
  const sc = await page.$eval('.scroll', el => [el.scrollWidth, el.clientWidth]);
  assert(sc[0] <= sc[1] + 1, `table scrolls sideways: ${sc}`);
});
test('rank: sort by air, then reverse', async open => {
  const { page } = await openRank(open);
  await page.click('[data-act="rsort:pm"]');
  const want = await page.evaluate(() => UT.CITY.ds.slice().sort((a, b) => a.pm - b.pm).map(d => d.i));
  eq(await page.evaluate(() => UT.rankOrder()), want, 'ascending by pm');
  eq(await page.$eval('th[data-k="pm"]', th => th.getAttribute('aria-sort')), 'ascending', 'aria-sort');
  await page.click('[data-act="rsort:pm"]');
  eq(await page.evaluate(() => UT.rankOrder()), want.slice().reverse(), 'descending by pm');
  eq(await page.$eval('th[data-k="pm"]', th => th.getAttribute('aria-sort')), 'descending', 'aria-sort 2');
  eq(await page.$eval('th[data-k="idx"]', th => th.getAttribute('aria-sort')), 'none', 'idx aria-sort');
});
test('rank: phone shows 5 values per row', async open => {
  const { page } = await openRank(open, { mobile: true });
  await page.evaluate(() => UT.setSheet('full'));
  await page.waitForTimeout(500);
  const vw = await page.evaluate(() => innerWidth);
  const rows = await page.$$eval('.rank tbody tr', trs => trs.map(tr => [...tr.querySelectorAll('td.mv')].map(td => { const r = td.getBoundingClientRect(); return { x: r.x, w: r.width, txt: td.textContent.trim() }; })));
  eq(rows.length, 7, 'rows');
  rows.forEach((cells, i) => { eq(cells.length, 5, `row ${i} metric cells`); cells.forEach(c => assert(c.x >= 0 && c.x + c.w <= vw + 1 && c.txt, `row ${i} cell off-screen or empty: ${JSON.stringify(c)}`)); });
  const sw = await page.evaluate(() => [document.scrollingElement.scrollWidth, innerWidth]);
  assert(sw[0] <= sw[1], `page scrolls sideways: ${sw}`);
});
test('rank: metric cells are tinted', async open => {
  const { page } = await openRank(open);
  const bg = await page.$$eval('.rank tbody td.mv', tds => tds.map(td => td.style.background || td.style.backgroundColor));
  eq(bg.length, 35, 'metric cells');
  assert(bg.every(Boolean), 'untinted cell');
});

// ---------------- Task 3: scatter ----------------
async function openAna(open, o, pair) {
  const env = await open(o);
  await ready(env.page);
  if (o && o.mobile) { await env.page.evaluate(() => UT.setSheet('full')); await env.page.waitForTimeout(450); }
  await env.page.click('[data-act="tab:ana"]');
  await env.page.waitForTimeout(500);
  if (pair) { await env.page.selectOption('#corX', pair[0]); await env.page.waitForTimeout(200); await env.page.selectOption('#corY', pair[1]); await env.page.waitForTimeout(400); }
  return env;
}
const scatGeom = page => page.evaluate(() => {
  const svg = document.querySelector('#scat'), vb = svg.viewBox.baseVal;
  const bb = el => { const b = el.getBBox(); return { x: b.x, y: b.y, width: b.width, height: b.height, t: el.textContent }; };
  return { W: vb.width, H: vb.height, labels: [...svg.querySelectorAll('text.pl')].map(bb), dots: [...svg.querySelectorAll('circle.pt')].map(bb),
    al: [...svg.querySelectorAll('text.al')].map(t => ({ t: t.textContent, tr: t.getAttribute('transform') || '' })),
    ax: [...svg.querySelectorAll('text.ax')].map(t => ({ t: t.textContent, x: +t.getAttribute('x'), y: +t.getAttribute('y') })) };
});
function checkLabels(g, tag) {
  assert(g.labels.length >= 5, `${tag}: only ${g.labels.length} labels drawn`);
  g.labels.forEach((a, i) => {
    assert(a.x >= 0 && a.y >= 0 && a.x + a.width <= g.W + 0.5 && a.y + a.height <= g.H + 0.5, `${tag}: label "${a.t}" outside the chart`);
    g.labels.forEach((b, j) => { if (j > i) assert(!inter(a, b, 0.5), `${tag}: labels "${a.t}" and "${b.t}" overlap`); });
    g.dots.forEach(d => assert(!inter(a, d, 0.5), `${tag}: label "${a.t}" covers a dot`));
  });
}
test('scatter: labels clear of each other and of dots (green/heat)', async open => { const { page } = await openAna(open); checkLabels(await scatGeom(page), 'green/lst'); });
test('scatter: labels clear (transit/air)', async open => { const { page } = await openAna(open, {}, ['transit', 'pm']); checkLabels(await scatGeom(page), 'transit/pm'); });
test('scatter: labels clear on a phone', async open => { const { page } = await openAna(open, { mobile: true }); checkLabels(await scatGeom(page), 'phone'); });
test('scatter: both axes titled', async open => {
  const { page } = await openAna(open);
  const g = await scatGeom(page);
  eq(g.al.length, 2, 'axis titles');
  assert(g.al.some(a => /^Зелень/.test(a.t) && !/rotate/.test(a.tr)), 'x title');
  assert(g.al.some(a => /^Жара/.test(a.t) && /rotate\(-90/.test(a.tr)), 'y title rotated');
});
test('scatter: ticks are round numbers', async open => {
  const { page } = await openAna(open);
  const g = await scatGeom(page);
  const num = s => +s.replace(/[\s+±]/g, '').replace(',', '.').replace('−', '-');
  for (const axis of ['x', 'y']) {
    const t = g.ax.filter(a => axis === 'x' ? a.y > g.H - 40 : a.y <= g.H - 40).map(a => num(a.t)).sort((a, b) => a - b);
    assert(t.length >= 3, `${axis}: ${t.length} ticks`);
    const st = t[1] - t[0], m = st / Math.pow(10, Math.floor(Math.log10(st)));
    assert([1, 2, 2.5, 5].some(n => Math.abs(m - n) < 1e-6), `${axis}: step ${st} is not round (${t})`);
    t.slice(1).forEach((v, i) => assert(Math.abs(v - t[i] - st) < 1e-6, `${axis}: uneven ticks ${t}`));
  }
});

// ---------------- Task 4: lens bar, legend, chat chips ----------------
async function lensFits(page, tag) {
  const r = await page.evaluate(() => {
    const q = s => document.querySelector(s), R = el => { const b = el.getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height }; };
    return { lbox: [q('.lbox').scrollWidth, q('.lbox').clientWidth], seg: [q('.seg').scrollWidth, q('.seg').clientWidth],
      btn: [...document.querySelectorAll('.seg button')].map(b => [b.scrollWidth, b.clientWidth]),
      spans: [...document.querySelectorAll('#lens .lg span')].map(R), bar: q('#lens .lg i') ? R(q('#lens .lg i')) : null, lens: R(q('#lens .lbox')), vw: innerWidth };
  });
  assert(r.lbox[0] <= r.lbox[1] + 1, `${tag}: lens box overflows ${r.lbox}`);
  assert(r.seg[0] <= r.seg[1] + 1, `${tag}: lens buttons scroll ${r.seg}`);
  r.btn.forEach((b, i) => assert(b[0] <= b[1] + 1, `${tag}: lens button ${i} clipped ${b}`));
  if (r.bar) r.spans.forEach((s, i) => assert(!inter(s, r.bar, 0.5), `${tag}: legend text ${i} overlaps the colour bar`));
  assert(r.lens.x >= 0 && r.lens.x + r.lens.width <= r.vw, `${tag}: lens bar off-screen`);
}
test('lens: nothing clipped with chat open (1440)', async open => {
  const { page } = await open(); await ready(page);
  await page.evaluate(() => UT.toggleChat(true)); await page.waitForTimeout(500);
  await lensFits(page, 'chat 1440');
  await page.evaluate(() => UT.setLens('transit')); await page.waitForTimeout(300);
  await lensFits(page, 'chat 1440 transit');
});
test('lens: nothing clipped on a 1024 laptop', async open => {
  const { page } = await open({ viewport: { width: 1024, height: 768 } }); await ready(page);
  await lensFits(page, '1024');
  await page.evaluate(() => UT.toggleChat(true)); await page.waitForTimeout(500);
  await lensFits(page, '1024 chat');
});
test('lens: nothing clipped with ranking and chat open', async open => {
  const { page } = await open(); await ready(page);
  await page.click('[data-act="tab:rank"]'); await page.evaluate(() => UT.toggleChat(true)); await page.waitForTimeout(900);
  await lensFits(page, 'rank+chat');
});
test('lens: transit legend has % on both ends', async open => {
  const { page } = await open(); await ready(page);
  await page.evaluate(() => UT.setLens('transit')); await page.waitForTimeout(200);
  const ends = await page.$$eval('#lens .lg b', bs => bs.map(b => b.textContent.trim()));
  eq(ends.length, 2, 'legend numbers');
  assert(ends.every(t => t.endsWith('%')), `legend ends: ${ends}`);
});
async function chipsFit(page, tag) {
  const r = await page.evaluate(() => {
    const c = document.querySelector('.chips'), ch = document.querySelector('#chat').getBoundingClientRect();
    return { sc: [c.scrollWidth, c.clientWidth], out: [...c.querySelectorAll('.chip')].filter(b => { const x = b.getBoundingClientRect(); return x.left < ch.left - 1 || x.right > ch.right + 1; }).length };
  });
  assert(r.sc[0] <= r.sc[1] + 1, `${tag}: chips scroll sideways ${r.sc}`);
  eq(r.out, 0, `${tag}: chips outside the chat`);
}
test('chat: suggestion chips wrap (desktop)', async open => { const { page } = await open(); await ready(page); await page.evaluate(() => UT.toggleChat(true)); await page.waitForTimeout(400); await chipsFit(page, 'desktop'); });
test('chat: suggestion chips wrap (phone)', async open => { const { page } = await open({ mobile: true }); await ready(page); await page.evaluate(() => UT.toggleChat(true)); await page.waitForTimeout(400); await chipsFit(page, 'phone'); });

// ---------------- Task 5: air now (Claude web search) ----------------
async function cityPanel(o, open) { const env = await open(o); await ready(env.page); await env.page.waitForTimeout(700); return env; }
test('air: button only when web search is offered', async open => {
  let env = await cityPanel({}, open);
  eq(await env.page.$$eval('[data-act="airnow"]', b => b.length), 1, 'with web search');
  await env.ctx.close();
  env = await cityPanel({ webSearch: false }, open);
  eq(await env.page.$$eval('[data-act="airnow"]', b => b.length), 0, 'without web search');
  await env.ctx.close();
  env = await cityPanel({ claude: null }, open);
  eq(await env.page.$$eval('[data-act="airnow"]', b => b.length), 0, 'signed-out viewer');
});
test('air: shows the reading, escapes text, links https sources only', async open => {
  const { page, calls } = await cityPanel({ sampleReply: { text: 'Вот данные: {"pm25":38.2,"aqi":107,"time":"14:00","station":"Test station","note":"<img src=x onerror=alert(1)> выше нормы"}', sources: [{ url: 'https://a.example/x', title: 'Source A' }, { url: 'http://b.example/y', title: 'Source B' }, { url: 'javascript:alert(1)', title: 'bad' }] } }, open);
  await page.click('[data-act="airnow"]');
  await page.waitForTimeout(900);
  const c = await calls(), last = c.sample[c.sample.length - 1];
  assert(last && last.opts.webSearch === true, 'sample called with webSearch');
  assert(/Oskemen/.test(last.input) && /Kazakhstan/.test(last.input), 'prompt names the city');
  const r = await page.$eval('#air', el => ({ txt: el.textContent, links: [...el.querySelectorAll('a')].map(a => a.getAttribute('href')), imgs: el.querySelectorAll('img').length }));
  assert(/38/.test(r.txt) && /Test station/.test(r.txt), 'reading shown: ' + r.txt.slice(0, 200));
  eq(r.links, ['https://a.example/x'], 'links');
  eq(r.imgs, 0, 'markup from the answer rendered');
});
test('air: not_granted hides the section', async open => {
  const { page } = await cityPanel({ sampleError: 'not_granted' }, open);
  await page.click('[data-act="airnow"]');
  await page.waitForTimeout(700);
  eq(await page.$$eval('[data-act="airnow"]', b => b.length), 0, 'button gone');
});
test('air: rate limit explains the wait', async open => {
  const { page } = await cityPanel({ sampleError: 'rate_limited' }, open);
  await page.click('[data-act="airnow"]');
  await page.waitForTimeout(700);
  assert(/минут/.test(await page.$eval('#air', el => el.textContent)), 'rate-limit message');
});
test('air: plain answer when it is not JSON', async open => {
  const { page } = await cityPanel({ sampleReply: { text: 'Свежих измерений не нашлось.', sources: [] } }, open);
  await page.click('[data-act="airnow"]');
  await page.waitForTimeout(700);
  assert(/Свежих измерений не нашлось/.test(await page.$eval('#air', el => el.textContent)), 'plain text shown');
});
test('air: no requests to Open-Meteo', async open => {
  const { page, requests } = await open(); await ready(page); await page.waitForTimeout(500);
  eq(requests.filter(u => /open-meteo/.test(u)), [], 'open-meteo requests');
});

// ---------- Task 6: deep links and Share ----------
const ARTURL = 'https://claude.ai/artifact/FToAs7h3mFDYzfSAdoGpMF';
const hashNow = page => page.evaluate(() => location.hash);
test('link: opens district and lens', async open => {
  const { page, errors } = await open({ first: true, hash: '#oskemen-metallurg-lst' });
  await ready(page);
  await page.waitForFunction(() => UT.S.sel === 0, null, { timeout: 15000 });
  eq(await page.evaluate(() => [UT.S.sel, UT.S.lens, UT.S.city]), [0, 'lst', 'oskemen'], 'state from the link');
  assert(await page.$eval('#welcome', el => el.hidden), 'welcome hidden for a shared link');
  eq(await page.evaluate(() => JSON.parse(localStorage.getItem('urbantwin2.prefs')).role || null), null, 'no role saved');
  eq(errors, [], 'no errors');
});
test('link: state writes hash', async open => {
  const { page } = await open();
  await ready(page);
  await page.evaluate(() => UT.setLens('pm'));
  await page.waitForTimeout(100);
  eq(await hashNow(page), '#oskemen-pm', 'lens in hash');
  await page.evaluate(() => UT.selectD(1));
  await page.waitForTimeout(100);
  eq(await hashNow(page), '#oskemen-left-bank-pm', 'district in hash');
  eq(await page.evaluate(() => UT.hash()), 'oskemen-left-bank-pm', 'UT.hash');
  await page.evaluate(() => UT.setLens('idx'));
  await page.waitForTimeout(100);
  eq(await hashNow(page), '#oskemen-left-bank', 'index lens is omitted');
});
test('link: hashchange applies', async open => {
  const { page } = await open();
  await ready(page);
  await page.evaluate(() => UT.selectD(2));
  await page.evaluate(() => { location.hash = '#oskemen-green'; });
  await page.waitForFunction(() => UT.S.lens === 'green', null, { timeout: 5000 });
  eq(await page.evaluate(() => UT.S.sel), -1, 'district cleared');
  await page.evaluate(() => { location.hash = '#OSKEMEN-Novaya-Gavan-transit'; });
  await page.waitForFunction(() => UT.S.sel === 5, null, { timeout: 5000 });
  eq(await page.evaluate(() => UT.S.lens), 'transit', 'case-insensitive');
});
test('link: bad hashes ignored', async open => {
  const a = await open({ hash: '#oskemen-nonexistent-lst' });
  await ready(a.page);
  await a.page.waitForTimeout(600);
  eq(await a.page.evaluate(() => [UT.S.city, UT.S.sel, UT.S.lens]), ['oskemen', -1, 'lst'], 'unknown district ignored');
  eq(a.errors, [], 'no errors (1)');
  await a.ctx.close();
  const { page, errors } = await open({ hash: '#settings' });
  await ready(page);
  await page.waitForTimeout(600);
  eq(await page.evaluate(() => [UT.S.city, UT.S.sel, UT.S.lens]), ['oskemen', -1, 'idx'], 'start view');
  eq(errors, [], 'no errors (2)');
});
test('link: language switch keeps hash', async open => {
  const { page } = await open();
  await ready(page);
  await page.evaluate(() => { UT.selectD(6); UT.setLens('lst'); });
  await page.waitForTimeout(100);
  const h = await hashNow(page);
  eq(h, '#oskemen-ulba-lst', 'before');
  await page.click('#bLang');
  await page.click('#langMenu [data-act="lang:en"]');
  await page.waitForTimeout(300);
  eq(await hashNow(page), h, 'after language switch');
});
test('share: copies link without ui', async open => {
  const { page } = await open({ ui: false, perms: true });
  await ready(page);
  await page.click('#bShare');
  await page.waitForTimeout(300);
  eq(await page.evaluate(() => navigator.clipboard.readText()), ARTURL + '#oskemen', 'clipboard');
  assert(await page.$eval('#toast', el => el.classList.contains('on')), 'toast shown');
});
test('share: opens platform share with ui', async open => {
  const { page, calls } = await open();
  await ready(page);
  await page.waitForTimeout(300);
  await page.click('#bShare');
  await page.waitForTimeout(200);
  eq((await calls()).share, [{ open: true }], 'share.set');
});
test('share: phone has it in the city menu, top bar fits', async open => {
  const { page } = await open({ ui: false, perms: true, mobile: true });
  await ready(page);
  assert(await page.$eval('#top', el => el.scrollWidth <= el.clientWidth + 1), 'top bar fits');
  await page.click('#cityBtn');
  await page.click('#cityMenu [data-act="share"]');
  await page.waitForTimeout(300);
  eq(await page.evaluate(() => navigator.clipboard.readText()), ARTURL + '#oskemen', 'clipboard');
});
test('share: top bar fits at 768 and 900', async open => {
  for (const w of [768, 900, 980]) {
    const env = await open({ viewport: { width: w, height: 800 } });
    await env.page.waitForTimeout(800);
    const r = await env.page.evaluate(() => { const t = document.querySelector('#top'), l = document.querySelector('#bLang').getBoundingClientRect(), n = document.querySelector('#cityName'); return { fit: l.right <= innerWidth - 8, trunc: n.scrollWidth > n.clientWidth }; });
    assert(r.fit, `top bar fits at ${w}`);
    assert(!r.trunc, `city name not cut at ${w}`);
    await env.ctx.close();
  }
});

// ---------- Task 7: narrated presentation ----------
const showOpen = async (open, o = {}) => {
  const env = await open(o);
  await ready(env.page);
  await env.page.evaluate(() => UT.startShow());
  await env.page.waitForTimeout(300);
  return env;
};
test('narr: hidden without tts', async open => {
  const { page } = await showOpen(open, { tts: false });
  eq(await page.$$eval('[data-act="shownarr"]', b => b.length), 0, 'no speaker button');
});
test('narr: off by default, speaks and advances', async open => {
  const { page, calls } = await showOpen(open, { ttsMs: 300 });
  eq(await page.$eval('[data-act="shownarr"]', b => b.getAttribute('aria-pressed')), 'false', 'off by default');
  eq((await calls()).speak.length, 0, 'silent until asked');
  await page.click('[data-act="shownarr"]');
  await page.waitForTimeout(150);
  const c1 = await calls();
  assert(c1.speak.length === 1 && /Усть-Каменогорск/.test(c1.speak[0].text), 'intro spoken: ' + JSON.stringify(c1.speak));
  eq(c1.speak[0].opts.language, 'ru', 'russian voice');
  await page.waitForFunction(() => UT.showState().n === 1, null, { timeout: 6000 });
  const top = await page.evaluate(() => { const d = UT.CITY.ds.slice().sort((a, b) => b.idx - a.idx)[0]; return d.label || d.ru; });
  await page.waitForTimeout(150);
  const c2 = await calls();
  assert(c2.speak[c2.speak.length - 1].text.includes(top), `district spoken (${top}): ` + c2.speak[c2.speak.length - 1].text);
  eq(await page.evaluate(() => JSON.parse(localStorage.getItem('urbantwin2.prefs')).narr), true, 'remembered');
});
test('narr: waits for the voice before moving on', async open => {
  const { page } = await showOpen(open, { ttsMs: 9500 });
  await page.click('[data-act="shownarr"]');
  await page.waitForTimeout(8600);
  eq(await page.evaluate(() => UT.showState().n), 0, 'still on the intro while speaking');
  await page.waitForFunction(() => UT.showState().n === 1, null, { timeout: 5000 });
});
test('narr: pause holds the voice, stop silences', async open => {
  // a long phrase: clicks are slow in the software-rendered test browser
  const { page, calls } = await showOpen(open, { ttsMs: 60000 });
  await page.click('[data-act="shownarr"]');
  await page.waitForTimeout(200);
  await page.click('.shb [data-act="showpause"]');
  await page.waitForTimeout(100);
  await page.click('.shb [data-act="showpause"]');
  await page.waitForTimeout(100);
  await page.click('.shb [data-act="showstop"]');
  await page.waitForTimeout(100);
  eq((await calls()).tts, ['pause', 'resume', 'stop'], 'tts controls');
});
test('narr: english', async open => {
  const { page, calls } = await showOpen(open, { lang: 'en' });
  await page.click('[data-act="shownarr"]');
  await page.waitForTimeout(150);
  const c = await calls();
  eq(c.speak[0].opts.language, 'en', 'english voice');
  assert(/Ust-Kamenogorsk|Oskemen/.test(c.speak[0].text), 'english text: ' + c.speak[0].text);
});

// ---------- intro (UrbanTwin 4): the halves lock, lines wind out of the logo's corners past every edge, UI flies in ----------
// the lines are drawn on a canvas by a worker (src/intro.js); window.__utIntro tells where they go and can draw any frame
const linesInfo = page => page.waitForFunction(() => window.__utIntro && window.__utIntro.info, null, { timeout: 15000 }).then(() => page.evaluate(() => {
  const r = document.querySelector('#intro .ilogo').getBoundingClientRect(), u = window.__utIntro;
  return { ...u.info, W: innerWidth, H: innerHeight, worker: u.worker, end: u.end, logo: { l: r.left, t: r.top, r: r.right, b: r.bottom } };
}));
const onLogo = (p, lg) => p[0] >= lg.l - 1 && p[0] <= lg.r + 1 && p[1] >= lg.t - 1 && p[1] <= lg.b + 1;
// a screenshot read in the page: whether line colours (cyan or green, not the light background) are near given
// points, and how many such pixels there are in all (scan)
const pixels = async (page, pts, scan) => {
  const b64 = (await page.screenshot()).toString('base64');
  return page.evaluate(async ([b64, pts, scan]) => {
    const bin = atob(b64), u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    const bmp = await createImageBitmap(new Blob([u8], { type: 'image/png' }));
    const c = new OffscreenCanvas(bmp.width, bmp.height).getContext('2d', { willReadFrequently: true });
    c.drawImage(bmp, 0, 0);
    const d = c.getImageData(0, 0, bmp.width, bmp.height).data, W = bmp.width, H = bmp.height, k = devicePixelRatio;
    const isLine = (x, y) => { const i = (y * W + x) * 4, r = d[i], g = d[i + 1], b = d[i + 2]; return g - r > 60 && (b > 150 || g > 150); };
    const near = (x, y) => { for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const X = Math.round(x * k + dx), Y = Math.round(y * k + dy); if (X >= 0 && Y >= 0 && X < W && Y < H && isLine(X, Y)) return true; } return false; };
    let n = 0;
    if (scan) for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) if (isLine(x, y)) n++;
    return { hits: pts.map(p => near(p[0], p[1])), n };
  }, [b64, pts, scan]);
};
const freeze = (page, t) => page.evaluate(async t => {
  document.getElementById('intro').getAnimations({ subtree: true }).forEach(a => { a.pause(); a.currentTime = t; });
  return window.__utIntro.seek(t);
}, t);
test('intro: plays and ends', async open => {
  const { page, errors } = await open({ intro: true });
  const r = await page.evaluate(() => { const i = document.getElementById('intro'); return i && { c: i.querySelectorAll('svg .ut-c').length, g: i.querySelectorAll('svg .ut-g').length, cv: !!i.querySelector('canvas.ilines') }; });
  assert(r && r.c > 0 && r.g > 0 && r.cv, 'logo strokes and the lines canvas in the intro: ' + JSON.stringify(r));
  assert((await linesInfo(page)).lines.length >= 12, 'lines');
  await ready(page);
  await page.waitForFunction(() => UT.introState() === 'done' && !document.getElementById('intro'), null, { timeout: 8000 });
  await page.waitForTimeout(1200);
  eq(await page.evaluate(() => [getComputedStyle(document.querySelector('#top')).opacity, getComputedStyle(document.querySelector('#panel')).opacity, getComputedStyle(document.querySelector('#lens')).opacity]), ['1', '1', '1'], 'UI fully in');
  eq(errors, [], 'no errors');
});
test('intro: all lines start together on the logo', async open => {
  const { page } = await open({ intro: true, hang: /data\/.*\.json/ });
  const r = await linesInfo(page);
  assert(r.lines.length >= 12, 'lines: ' + r.lines.length);
  const off = r.lines.filter(l => !onLogo(l.first, r.logo));
  assert(!off.length, 'lines that start off the logo: ' + JSON.stringify(off.map(l => l.first)) + ' logo ' + JSON.stringify(r.logo));
  // one clock for every line: the frame just after they start shows every head, on its corner of the logo
  await page.evaluate(() => { document.querySelector('#intro .ilogo').style.visibility = 'hidden'; });
  const before = await freeze(page, r.T0 - 20), f = await freeze(page, r.T0 + 17), px = await pixels(page, f.heads);
  eq(before.heads.length, 0, 'nothing drawn before the start');
  eq(f.heads.length, r.lines.length, 'every line drawn at its first frame');
  const unseen = f.heads.filter((h, i) => !onLogo(h, r.logo) || !px.hits[i]);
  assert(!unseen.length, 'heads not drawn on the logo at the first frame: ' + JSON.stringify(unseen));
});
test('intro: lines are curved', async open => {
  const { page } = await open({ intro: true, hang: /data\/.*\.json/ });
  const r = await linesInfo(page);
  assert(r.lines.every(l => l.turn >= 20), 'heading change along each line (deg): ' + r.lines.map(l => l.turn.toFixed(0)).join(' '));
  // a wave, not one arc: the heading turns one way and then back along every line
  assert(r.lines.every(l => l.flips >= 1), 'turns that reverse along each line: ' + r.lines.map(l => l.flips).join(' '));
  // and the drawing follows: mid-way, every head is drawn where the path says
  const f = await freeze(page, r.T0 + r.DUR * 0.35), px = await pixels(page, f.heads);
  const miss = f.heads.filter((h, i) => h[0] > 2 && h[1] > 2 && h[0] < r.W - 2 && h[1] < r.H - 2 && !px.hits[i]);
  eq(miss.length, 0, 'heads not drawn mid-way: ' + JSON.stringify(miss));
});
// a line that does not become a building (a ray, the ground or the street) runs out past the screen edge
const offScreen = (l, r) => l.end.every(p => p[0] <= -r.w0 || p[0] >= r.W + r.w0 || p[1] <= -r.w0 || p[1] >= r.H + r.w0);
test('intro: lines that do not build the city leave the screen', async open => {
  const { page } = await open({ intro: true, hang: /data\/.*\.json/ });
  const r = await linesInfo(page);
  const seen = r.lines.filter(l => l.to !== 'building' && !offScreen(l, r));
  eq(seen.length, 0, 'lines with a part still on screen at the end: ' + JSON.stringify(seen.slice(0, 2).map(l => l.end)));
});
test('intro: lines move for 2-3 s and the whole scene takes under 4 s', async open => {
  const { page } = await open({ intro: true, hang: /data\/.*\.json/ });
  const r = await linesInfo(page);
  const moving = Math.max(r.T0 + r.DUR, ...(r.buildings || []).map(b => b.at));
  assert(moving >= 2000 && moving <= 3000, 'lines move until ' + moving + ' ms');
  assert(r.scene >= moving && r.scene <= 3600, 'the scene is complete at ' + r.scene + ' ms');
  // a short hold on the finished picture, then the app may take over
  assert(r.end - r.scene >= 200 && r.end - r.scene <= 800 && r.end <= 4000, 'the intro lasts at least ' + r.end + ' ms');
  assert(/^cubic-bezier\(/.test(r.easing), 'a custom progress curve: ' + r.easing);
});
test('intro: without a drawing worker the page draws the same lines, then cleans up', async open => {
  // a browser that cannot hand a canvas to a worker (older Safari): the same renderer runs on the page
  const { page, errors } = await open({ intro: true, init: () => { delete HTMLCanvasElement.prototype.transferControlToOffscreen; } });
  const r = await linesInfo(page);
  eq(r.worker, false, 'the page draws the lines');
  assert(r.lines.length >= 12 && r.lines.every(l => l.turn >= 20), 'curved lines: ' + r.lines.map(l => l.turn.toFixed(0)).join(' '));
  await page.evaluate(() => { document.querySelector('#intro .ilogo').style.visibility = 'hidden'; });
  const f = await freeze(page, r.T0 + r.DUR * 0.35), px = await pixels(page, f.heads);
  const miss = f.heads.filter((h, i) => h[0] > 2 && h[1] > 2 && h[0] < r.W - 2 && h[1] < r.H - 2 && !px.hits[i]);
  eq(miss.length, 0, 'heads not drawn mid-way: ' + JSON.stringify(miss));
  await ready(page);
  await page.waitForFunction(() => UT.introState() === 'done' && !document.getElementById('intro') && !window.__utIntro.alive, null, { timeout: 8000 });
  eq(errors, [], 'no errors');
});
test('intro: lines are drawn off the main thread and keep moving while it is busy', async open => {
  const { page } = await open({ intro: true, hang: /data\/.*\.json/ });
  const r = await linesInfo(page);
  assert(r.worker, 'a worker draws the lines');
  // hold the page's main thread for 700 ms while the lines move; the worker keeps drawing frames
  const t = await page.evaluate(async T0 => {
    const u = window.__utIntro, now = () => performance.now() - u.t0;
    while (now() < T0 + 100) await new Promise(r => setTimeout(r, 10));
    const a = now(), end = performance.now() + 700;
    while (performance.now() < end) { /* busy */ }
    return [a, now()];
  }, r.T0);
  const fr = await page.evaluate(() => window.__utIntro.frames());
  const inside = fr.filter(x => x > t[0] + 50 && x < t[1] - 50);
  assert(inside.length >= 3, 'frames drawn while the main thread was busy ' + JSON.stringify(t) + ': ' + inside.length);
});
test('intro: only transform and opacity animate', async open => {
  const { page } = await open({ intro: true });
  const props = () => page.evaluate(() => {
    const out = new Set();
    document.getAnimations().forEach(a => { const t = a.effect && a.effect.target; if (t && t.closest && t.closest('#intro')) a.effect.getKeyframes().forEach(f => Object.keys(f).forEach(k => out.add(k))); });
    return [...out];
  });
  const seen = new Set();
  for (const ms of [50, 400, 900]) { await page.waitForTimeout(ms === 50 ? 50 : 450); (await props()).forEach(k => seen.add(k)); }
  await ready(page);
  await page.waitForFunction(() => UT.introState() !== 'on', null, { timeout: 8000 });
  (await props()).forEach(k => seen.add(k));
  const bad = [...seen].filter(k => !['transform', 'opacity', 'offset', 'computedOffset', 'easing', 'composite'].includes(k));
  eq(bad, [], 'animated properties in the intro (seen: ' + [...seen].join(',') + ')');
  assert(seen.has('transform') && seen.has('opacity'), 'the intro does animate: ' + [...seen].join(','));
});
test('intro: skip removes everything', async open => {
  for (const how of ['click', 'key']) {
    const { page, ctx } = await open({ intro: true, hang: /data\/.*\.json/ });
    await linesInfo(page);
    await page.evaluate(() => { window.__ia = document.getElementById('intro').getAnimations({ subtree: true }); });
    if (how === 'click') await page.mouse.click(300, 200); else await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.getElementById('intro'), null, { timeout: 1500 });
    const r = await page.evaluate(() => ({ left: window.__ia.filter(a => a.playState === 'running' || a.playState === 'paused').length, n: window.__ia.length, drawing: window.__utIntro.alive }));
    assert(r.n >= 3 && r.left === 0 && r.drawing === false, how + ': intro still running after the skip: ' + JSON.stringify(r));
    await ctx.close();
  }
});
test('intro: reduced motion has no lines', async open => {
  const { page } = await open({ intro: true, reducedMotion: true });
  const r = await page.evaluate(() => ({ lines: document.querySelectorAll('#intro canvas').length, anim: document.getElementById('intro').getAnimations({ subtree: true }).filter(a => a.effect.target.closest('.ilogo,.iwm')).length, op: [...document.querySelectorAll('#intro .ilogo svg,#intro .iwm')].map(s => getComputedStyle(s).opacity), text: getComputedStyle(document.querySelector('#intro .itx')).opacity }));
  eq(r, { lines: 0, anim: 0, op: ['1', '1', '1', '1'], text: '1' }, 'a still, whole logo and wordmark with the loading line');
  // nothing to watch, so the page is not held for the animation's length
  eq(await page.evaluate(() => window.__utIntro.end), 1200, 'shortest intro with reduced motion (ms)');
  await ready(page);
  await page.waitForFunction(() => !document.getElementById('intro'), null, { timeout: 4000 });
});
test('intro: small, wide and landscape screens', async open => {
  for (const vp of [{ width: 360, height: 800, touch: true }, { width: 1920, height: 1080 }, { width: 844, height: 390, touch: true }]) {
    const { page, ctx } = await open({ intro: true, viewport: { width: vp.width, height: vp.height }, touch: vp.touch });
    const r = await linesInfo(page);
    assert(r.logo.l >= 0 && r.logo.r <= vp.width && r.logo.t >= 0 && r.logo.b <= vp.height, vp.width + ': logo on screen ' + JSON.stringify(r.logo));
    assert(r.lines.every(l => onLogo(l.first, r.logo)), vp.width + ': lines start on the logo');
    eq(r.lines.filter(l => l.to !== 'building' && !offScreen(l, r)).length, 0, vp.width + ': lines left on screen at the end');
    await ready(page);
    await page.waitForFunction(() => !document.getElementById('intro'), null, { timeout: 8000 });
    await ctx.close();
  }
});
test('intro: lines leave past every edge (desktop and phone)', async open => {
  for (const o of [{ intro: true }, { intro: true, mobile: true }]) {
    const env = await open({ ...o, hang: /data\/.*\.json/ });
    const { W, H, lines } = await linesInfo(env.page);
    const heads = lines.filter(l => l.to !== 'building').map(l => l.end[0]);
    assert(heads.some(p => p[0] < 0), 'left edge ' + JSON.stringify(o));
    assert(heads.some(p => p[0] > W), 'right edge ' + JSON.stringify(o));
    assert(heads.some(p => p[1] < 0), 'top edge ' + JSON.stringify(o));
    assert(heads.some(p => p[1] > H), 'bottom edge ' + JSON.stringify(o));
    await env.ctx.close();
  }
});
test('intro: click skips', async open => {
  const { page } = await open({ intro: true });
  await page.mouse.click(400, 300);
  await page.waitForFunction(() => !document.getElementById('intro'), null, { timeout: 1500 });
  await ready(page);
  eq(await page.evaluate(() => UT.introState()), 'done', 'state');
});
test('intro: hot reload skips it', async open => {
  const { page } = await open({ intro: true, hot: { city: 'oskemen', role: 'skip', lang: 'ru' } });
  await page.waitForFunction(() => !document.getElementById('intro'), null, { timeout: 1500 });
  assert(!(await page.evaluate(() => !!(window.UT && UT.ready && UT.ready()))), 'gone before the city is ready');
});
test('intro: first visit gets the welcome right after it', async open => {
  const { page } = await open({ intro: true, first: true });
  await page.waitForFunction(() => !document.getElementById('intro') && !document.getElementById('welcome').hidden, null, { timeout: 8000 });
});

// ---------- intro, second act (owner's sketch): the lines build a small city, then it comes alive ----------
// what is drawn near each point: the frame differs from the bare background there (any colour, faint lines too)
const shot64 = async page => (await page.screenshot()).toString('base64');
const inked = (page, base, cur, pts) => page.evaluate(async ([base, cur, pts]) => {
  const load = async b64 => {
    const bin = atob(b64), u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    const bmp = await createImageBitmap(new Blob([u8], { type: 'image/png' }));
    const c = new OffscreenCanvas(bmp.width, bmp.height).getContext('2d', { willReadFrequently: true });
    c.drawImage(bmp, 0, 0);
    return { d: c.getImageData(0, 0, bmp.width, bmp.height).data, W: bmp.width, H: bmp.height };
  };
  const a = await load(base), b = await load(cur), k = devicePixelRatio;
  const diff = (x, y) => { const i = (y * a.W + x) * 4; return Math.abs(a.d[i] - b.d[i]) + Math.abs(a.d[i + 1] - b.d[i + 1]) + Math.abs(a.d[i + 2] - b.d[i + 2]); };
  return pts.map(p => {
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const X = Math.round(p[0] * k + dx), Y = Math.round(p[1] * k + dy);
      if (X >= 0 && Y >= 0 && X < a.W && Y < a.H && diff(X, Y) > 30) return true;
    }
    return false;
  });
}, [base, cur, pts]);
const hideIntroDom = page => page.evaluate(() => { document.querySelectorAll('#intro .ilogo,#intro .iwm,#intro .itx').forEach(e => { e.style.visibility = 'hidden'; }); });
test('intro: mid-way the lines turn into buildings', async open => {
  const { page } = await open({ intro: true, hang: /data\/.*\.json/ });
  const r = await linesInfo(page);
  const B = r.buildings || [];
  const left = B.filter(b => b.land[0] < r.logo.l), right = B.filter(b => b.land[0] > r.logo.r);
  assert(left.length >= 3 && right.length >= 3, 'towers on each side of the logo: ' + left.length + ' + ' + right.length);
  B.forEach((b, j) => {
    // the tower is a line that landed on its roof: the line ends there, mid-way through the intro
    const l = r.lines[b.line];
    assert(l && l.to === 'building', 'tower ' + j + ' has its line');
    assert(l.end.every(p => Math.hypot(p[0] - b.land[0], p[1] - b.land[1]) < 1.5), 'line ' + b.line + ' ends on its roof: ' + JSON.stringify([l.end, b.land]));
    assert(b.at > r.T0 + 300 && b.at < r.scene - 800, 'tower ' + j + ' lands mid-way: ' + b.at);
    // and the tower stands on the ground
    const foot = [b.out[0][1], b.out[b.out.length - 1][1]].map(y => Math.round(y));
    eq(foot, [Math.round(r.ground), Math.round(r.ground)], 'tower ' + j + ' walls reach the ground');
  });
  // once its line has poured it out, the whole outline is drawn
  await hideIntroDom(page);
  for (const b of B) {
    await freeze(page, b.t + 20);
    const px = await pixels(page, b.pts);
    const miss = b.pts.filter((p, i) => !px.hits[i]);
    eq(miss.length, 0, 'outline points not drawn (tower landing at ' + b.land.map(Math.round) + '): ' + JSON.stringify(miss.slice(0, 4)));
  }
});
test('intro: then trees, smoke, weather and transit appear', async open => {
  const { page } = await open({ intro: true, hang: /data\/.*\.json/ });
  const r = await linesInfo(page);
  const D = r.details || [];
  eq([...new Set(D.map(d => d.kind))].sort(), ['bus', 'cloud', 'smoke', 'stop', 'sun', 'tree', 'wind'], 'what comes to life');
  const built = Math.min(...r.buildings.map(b => b.t));
  const early = D.filter(d => d.t0 < built - 1 || d.t1 > r.scene);
  eq(early.map(d => [d.kind, d.t0, d.t1]), [], 'details start after the first tower is drawn and are complete with the scene (' + built + '..' + r.scene + ')');
  await hideIntroDom(page);
  await freeze(page, r.T0 - 20);
  const base = await shot64(page);
  await freeze(page, r.scene);
  const cur = await shot64(page);
  for (const d of D) {
    const hit = await inked(page, base, cur, d.pts);
    eq(hit.filter(h => !h).length, 0, d.kind + ' at ' + d.box.l.toFixed(0) + ',' + d.box.t.toFixed(0) + ': points not drawn at the end of ' + d.pts.length);
  }
});
test('intro: the wordmark comes after the city', async open => {
  const { page } = await open({ intro: true, hang: /data\/.*\.json/ });
  const r = await linesInfo(page);
  const wm = () => page.evaluate(() => { const e = document.querySelector('#intro .iwm'); return e && { text: e.textContent, op: +getComputedStyle(e).opacity }; });
  await freeze(page, Math.min(...r.buildings.map(b => b.t)));
  const a = await wm();
  await freeze(page, r.scene);
  const b = await wm();
  eq(a && a.text, 'UrbanTwin', 'the wordmark');
  eq([a.op, b.op], [0, 1], 'hidden while the first tower is drawn, shown with the finished scene');
});
test('intro: the city fits every screen and nothing overlaps', async open => {
  const ov = (a, b) => a.l < b.r - 0.5 && b.l < a.r - 0.5 && a.t < b.b - 0.5 && b.t < a.b - 0.5;
  for (const [tag, w, h, touch] of LAYOUTS) {
    const { page, ctx } = await open({ intro: true, hang: /data\/.*\.json/, viewport: { width: w, height: h }, touch });
    const r = await linesInfo(page);
    await freeze(page, r.scene);
    const dom = await page.evaluate(() => {
      const box = s => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom }; };
      return { wm: box('#intro .iwm'), tx: box('#intro .itx') };
    });
    const B = (r.buildings || []).map(b => b.box), sky = (r.details || []).filter(d => /^(sun|cloud|wind)$/.test(d.kind)).map(d => ({ k: d.kind, ...d.box }));
    const inside = b => b && b.l >= 2 && b.t >= 2 && b.r <= w - 2 && b.b <= h - 2, p = [];
    if (B.filter(b => b.r <= r.logo.l).length < 3 || B.filter(b => b.l >= r.logo.r).length < 3) p.push('fewer than 3 towers a side');
    B.forEach((b, i) => {
      if (!inside(b)) p.push('tower ' + i + ' off screen');
      if (ov(b, r.logo)) p.push('tower ' + i + ' on the logo');
      B.forEach((c, j) => { if (j > i && ov(b, c)) p.push('towers ' + i + ' and ' + j + ' overlap'); });
    });
    (r.details || []).forEach(d => { if (!inside(d.box)) p.push(d.kind + ' off screen'); });
    sky.forEach((s, i) => {
      B.forEach((b, j) => { if (ov(s, b)) p.push(s.k + ' over tower ' + j); });
      if (ov(s, r.logo)) p.push(s.k + ' over the logo');
      sky.forEach((o, j) => { if (j > i && ov(s, o)) p.push(s.k + ' over ' + o.k); });
    });
    if (!inside(dom.wm)) p.push('wordmark off screen');
    else {
      if (ov(dom.wm, r.logo)) p.push('wordmark on the logo');
      B.forEach((b, j) => { if (ov(dom.wm, b)) p.push('wordmark on tower ' + j); });
      if (dom.wm.t < r.street + 4) p.push('wordmark above the street line');
    }
    if (!dom.tx || dom.tx.b > h - 2 || (dom.wm && dom.tx.t < dom.wm.b)) p.push('loading line off screen or on the wordmark');
    eq(p, [], tag);
    await ctx.close();
  }
});
// the hand-off: the intro's logo and wordmark fly onto the top bar's own; the bar's pair stays hidden until they land,
// so the screen never shows two of each
const handOff = async page => {
  await linesInfo(page);
  await page.waitForFunction(() => performance.now() - window.__utIntro.t0 > window.__utIntro.end, null, { timeout: 15000 });
  await page.evaluate(() => window.__utIntroEnd(false));
};
test('intro: the logo and the wordmark land on the top bar', async open => {
  const { page } = await open({ intro: true, hang: /data\/.*\.json/ });
  await handOff(page);
  // jump every transition and the bar's entrance to their ends, then compare where things are
  const r = await page.evaluate(() => {
    document.getAnimations().forEach(a => { try { a.finish(); } catch (e) { /* an endless animation */ } });
    const box = s => { const b = document.querySelector(s).getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2, b.height]; };
    return { lg: [box('#intro .ilogo'), box('.brand .lgo')], wm: [box('#intro .iwm'), box('.brand .wm')] };
  });
  for (const k of ['lg', 'wm']) {
    const [a, b] = r[k];
    assert(Math.abs(a[0] - b[0]) < 1.5 && Math.abs(a[1] - b[1]) < 1.5 && Math.abs(a[2] / b[2] - 1) < 0.06, k + ' lands off the bar: ' + JSON.stringify(r[k]));
  }
});
test('intro: the bar shows one logo during the hand-off', async open => {
  const { page } = await open({ intro: true, hang: /data\/.*\.json/ });
  await handOff(page);
  await page.waitForTimeout(250);
  const mid = await page.evaluate(() => getComputedStyle(document.querySelector('.brand')).opacity);
  await page.waitForFunction(() => !document.getElementById('intro'), null, { timeout: 3000 });
  const after = await page.evaluate(() => getComputedStyle(document.querySelector('.brand')).opacity);
  eq([mid, after], ['0', '1'], "the bar's own logo and wordmark wait under the flying ones");
});
test('intro: the scene keeps living while the city loads', async open => {
  const { page } = await open({ intro: true, hang: /data\/.*\.json/ });
  const r = await linesInfo(page);
  await page.waitForFunction(t => performance.now() - window.__utIntro.t0 > t, r.scene + 900, { timeout: 15000 });
  const fr = await page.evaluate(() => window.__utIntro.frames());
  assert(fr.some(x => x > r.scene + 400), 'frames drawn after the scene is complete; the last at ' + fr[fr.length - 1]);
  eq(await page.evaluate(() => window.__utIntro.alive), true, 'still drawing');
});

// ---------- Task 9: visual refinement and motion ----------
// the underline sits under the tab's text: the button's box minus its side padding
const indGap = (page, ind, btn, inset) => page.evaluate(([ind, btn, inset]) => {
  const i = document.querySelector(ind).getBoundingClientRect(), b = document.querySelector(btn), r = b.getBoundingClientRect(), cs = getComputedStyle(b);
  const pl = inset ? parseFloat(cs.paddingLeft) : 0, pr = inset ? parseFloat(cs.paddingRight) : 0;
  return [Math.abs(i.left - (r.left + pl)), Math.abs(i.width - (r.width - pl - pr))];
}, [ind, btn, inset]);
// waits until the element's transitions have run out (a frame can start them late under software 3D)
const settle = (page, sel) => page.waitForFunction(s => { const e = document.querySelector(s); return e && e.getAnimations().length === 0; }, sel, { timeout: 8000 });
test('ui: tab indicator follows the active tab', async open => {
  const { page } = await open();
  await ready(page);
  await page.click('#tabs [data-act="tab:rank"]');
  await settle(page, '#tabs .tind');
  const [dx, dw] = await indGap(page, '#tabs .tind', '#tabs [aria-selected="true"]', true);
  assert(dx <= 2 && dw <= 2, `tab indicator off by ${dx}/${dw}`);
});
test('ui: lens indicator follows the active layer', async open => {
  for (const o of [{}, { mobile: true }]) {
    const env = await open(o);
    await ready(env.page);
    await env.page.evaluate(() => UT.setLens('lst'));
    await settle(env.page, '#lens .sind');
    const [dx, dw] = await indGap(env.page, '#lens .sind', '#lens .seg [aria-selected="true"]', false);
    assert(dx <= 2 && dw <= 2, `lens indicator off by ${dx}/${dw} ${JSON.stringify(o)}`);
    await env.ctx.close();
  }
});
test('ui: index ring with a counted number', async open => {
  const { page } = await open();
  await ready(page);
  await page.evaluate(() => UT.selectD(0));
  const r = await page.evaluate(() => { const g = document.querySelector('.score .ring'); return g && { label: g.getAttribute('aria-label'), role: g.getAttribute('role'), idx: Math.round(UT.CITY.ds[0].idx) }; });
  assert(r && r.role === 'img' && r.label.includes(String(r.idx)), 'ring with label: ' + JSON.stringify(r));
  await page.waitForTimeout(1000);
  eq(await page.$eval('.score b', b => b.textContent), String(r.idx), 'number counted up to the index');
});
test('ui: content animates only when the view changes', async open => {
  const { page } = await open();
  await ready(page);
  await page.evaluate(() => UT.setLens('pm'));
  assert(await page.$eval('#pbody', b => b.classList.contains('pin')), 'entry on a layer change');
  await page.evaluate(() => UT.renderAll());
  assert(!(await page.$eval('#pbody', b => b.classList.contains('pin'))), 'no entry when nothing changed');
});
test('ui: show progress runs and holds on pause', async open => {
  const { page } = await open({ tts: false });
  await ready(page);
  await page.evaluate(() => UT.startShow());
  await page.waitForTimeout(400);
  const running = () => page.$eval('#show .shprog i', i => i.getAnimations().filter(a => a.playState === 'running').length);
  assert(await running() > 0, 'bar runs');
  await page.click('.shb [data-act="showpause"]');
  const t1 = await page.$eval('#show .shprog i', i => getComputedStyle(i).transform);
  await page.waitForTimeout(600);
  const t2 = await page.$eval('#show .shprog i', i => getComputedStyle(i).transform);
  eq(t2, t1, 'bar holds while paused');
  eq(await running(), 0, 'no running animation while paused');
});
test('ui: reduced motion keeps indicators still', async open => {
  const { page } = await open({ reducedMotion: true });
  await ready(page);
  eq(await page.$eval('#tabs .tind', i => getComputedStyle(i).transitionDuration), '0s', 'tab indicator');
  eq(await page.$eval('#lens .sind', i => getComputedStyle(i).transitionDuration), '0s', 'lens indicator');
});

// ---------- the site outside Claude (GitHub Pages): Open-Meteo instead of Claude's web search, own address in links ----------
const { BASE } = require('./lib.cjs');
test('pages: weather and air from Open-Meteo outside Claude', async open => {
  const { page } = await open({ claude: null, meteo: true });
  await ready(page);
  await page.waitForSelector('#pbody .live', { timeout: 15000 });
  const t = await page.$eval('#pbody .live', s => s.textContent.replace(/\s+/g, ' '));
  assert(/42/.test(t) && /PM2\.5/.test(t) && /Open-Meteo/.test(t), 'live block: ' + t);
  assert(!(await page.$('#air')), 'no Claude search block outside Claude');
});
test('pages: inside Claude the page does not call Open-Meteo', async open => {
  const { page, requests } = await open({ meteo: true });
  await ready(page);
  await page.waitForTimeout(1500);
  assert(!requests.some(u => /open-meteo/.test(u)), 'no Open-Meteo request inside Claude');
  assert(!(await page.$('#pbody .live')), 'no Open-Meteo block inside Claude');
});
test('pages: share copies the address of the site itself outside Claude', async open => {
  const { page } = await open({ claude: null, perms: true });
  await ready(page);
  await page.evaluate(() => UT.selectD(3));
  await page.click('#bShare');
  await page.waitForTimeout(300);
  const h = await page.evaluate(() => UT.hash());
  assert(h.startsWith('oskemen-'), 'district hash: ' + h);
  eq(await page.evaluate(() => navigator.clipboard.readText()), BASE.split('#')[0] + '#' + h, 'clipboard');
});
test('pages: the time of the Open-Meteo reading stays on one line', async open => {
  for (const o of [{}, { mobile: true }]) {
    const { page } = await open({ claude: null, meteo: true, ...o });
    await ready(page);
    await page.waitForSelector('#pbody .live', { timeout: 15000 });
    const lines = await page.evaluate(() => {
      const p = document.querySelector('#pbody .live .src'), want = p.querySelector('time').textContent.trim();
      const w = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
      for (let n; (n = w.nextNode());) {
        const i = n.data.indexOf(want);
        if (i < 0) continue;
        const r = document.createRange();
        r.setStart(n, i); r.setEnd(n, i + want.length);
        return new Set([...r.getClientRects()].map(x => Math.round(x.top))).size;
      }
      return -1;
    });
    eq(lines, 1, (o.mobile ? 'phone' : 'desktop') + ': lines taken by the reading time');
  }
});

// ---------------- UrbanTwin 4: lighter page and rasters ----------------
test('perf: the page carries the logo once, as a vector', async open => {
  const { page } = await open();
  await ready(page);
  const r = await page.evaluate(async () => {
    const html = await (await fetch(location.href.split('#')[0])).text();
    const png = html.match(/data:image\/png;base64,[A-Za-z0-9+/=]+/g) || [];
    return { png: png.map(s => s.length), sym: !!document.querySelector('svg symbol#utlogo'), brand: !!document.querySelector('#top .brand svg use'), load: !!document.querySelector('#loading svg use') };
  });
  assert(r.png.length <= 1 && r.png.every(n => n < 4000), 'raster logos in the page: ' + JSON.stringify(r.png));
  assert(r.sym && r.brand && r.load, 'logo symbol and its uses: ' + JSON.stringify(r));
});
test('perf: terrain and satellite load as WebP', async open => {
  const { page, requests } = await open();
  await ready(page);
  const ras = requests.filter(u => /oskemen_(sat|dem)\./.test(u)).map(u => u.split('/').pop());
  eq(ras.sort(), ['oskemen_dem.webp', 'oskemen_sat.webp'], 'raster requests');
});
test('perf: WebP rasters decode to the same pixels as the PNG', async open => {
  const { page } = await open();
  await ready(page);
  // terrain heights are packed in the DEM's channels, so a single changed value would bend the ground
  const r = await page.evaluate(async () => {
    const px = async url => {
      const bmp = await createImageBitmap(await (await fetch(url)).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
      const c = new OffscreenCanvas(bmp.width, bmp.height).getContext('2d', { willReadFrequently: true });
      c.drawImage(bmp, 0, 0);
      return c.getImageData(0, 0, bmp.width, bmp.height).data;
    };
    const out = {};
    for (const k of ['dem', 'sat']) {
      const [a, b] = await Promise.all([px('data/oskemen_' + k + '.webp'), px('data/oskemen_' + k + '.png')]);
      let diff = a.length === b.length ? 0 : -1;
      if (!diff) for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) diff++;
      out[k] = { n: a.length, diff };
    }
    return out;
  });
  assert(r.dem.n > 0 && r.dem.diff === 0 && r.sat.diff === 0, 'pixel differences: ' + JSON.stringify(r));
});
test('perf: PNG fallback when WebP is missing', async open => {
  const { page, requests } = await open({ block: /\.webp$/ });
  await ready(page);
  assert(requests.some(u => /oskemen_sat\.png$/.test(u)) && requests.some(u => /oskemen_dem\.png$/.test(u)), 'PNG requested after WebP failed');
  await page.evaluate(() => UT.setLens('lst'));
  const r = await page.evaluate(() => ({ sat: !!UT.E.C.sat, dem: !!UT.E.C.dem, on: UT.E.U.satOn.value }));
  eq(r, { sat: true, dem: true, on: 1 }, 'satellite and terrain from PNG');
});
test('perf: progress bars animate transform, not width', async open => {
  const { page } = await open({ intro: true });
  const st = await page.evaluate(() => {
    const tp = (el, pseudo) => (el ? getComputedStyle(el, pseudo).transitionProperty : 'missing');
    return { lbar: tp(document.querySelector('#lbar')), intro: tp(document.querySelector('#intro .itx i'), '::after') };
  });
  await ready(page);
  const after = await page.evaluate(() => ({ w: document.querySelector('#lbar').style.width }));
  assert(!/width/.test(st.lbar) && !/width/.test(st.intro), 'transition properties: ' + JSON.stringify(st));
  eq(after.w, '', 'the loading bar is not sized by width');
});
test('perf: phone dock and map buttons follow the sheet with transform', async open => {
  const { page } = await open({ mobile: true });
  await ready(page);
  const tp = await page.evaluate(() => [getComputedStyle(document.querySelector('#lens')).transitionProperty, getComputedStyle(document.querySelector('#mapbtns')).transitionProperty]);
  assert(tp.every(t => !/bottom/.test(t)), 'transitions: ' + JSON.stringify(tp));
  const y0 = await page.evaluate(() => document.querySelector('#lens').getBoundingClientRect().bottom);
  await page.evaluate(() => UT.setSheet('half'));
  await page.waitForTimeout(600);
  const y1 = await page.evaluate(() => ({ lens: document.querySelector('#lens').getBoundingClientRect().bottom, sheet: document.querySelector('#panel').getBoundingClientRect().top }));
  assert(y1.lens < y0 - 100 && Math.abs(y1.lens - (y1.sheet - 10)) <= 2, 'dock sits 10 px above the half sheet: ' + JSON.stringify({ y0, ...y1 }));
});

// ---------------- UrbanTwin 4: design system and component polish ----------------
const TOKENS = {
  colour: ['--bg', '--paper', '--sunken', '--raised', '--ink', '--ink2', '--ink3', '--rule', '--line', '--acc', '--acc2', '--accs', '--b1', '--b2', '--good', '--goods', '--warn', '--warns', '--bad', '--bads'],
  type: ['--fs1', '--fs2', '--fs3', '--fs4', '--fs5', '--fs6', '--fs7', '--fs8'],
  space: ['--s1', '--s2', '--s3', '--s4', '--s5', '--s6', '--s7', '--s8'],
  radius: ['--r1', '--r2', '--r3', '--r4'],
  elevation: ['--e1', '--e2', '--e3'],
  motion: ['--fast', '--mid', '--slow', '--out', '--io']
};
test('ds: tokens exist', async open => {
  const { page } = await open(); await ready(page);
  const all = Object.values(TOKENS).flat();
  const v = await page.evaluate(T => { const cs = getComputedStyle(document.documentElement); return Object.fromEntries(T.map(t => [t, cs.getPropertyValue(t).trim()])); }, all);
  eq(all.filter(t => !v[t]), [], 'missing tokens');
  eq(TOKENS.type.map(t => v[t]), ['11px', '12px', '13px', '14px', '15px', '17px', '22px', '30px'], 'type scale');
  eq(TOKENS.space.map(t => v[t]), ['4px', '8px', '12px', '16px', '20px', '24px', '32px', '40px'], 'spacing on a 4-px scale');
  eq(TOKENS.radius.map(t => v[t]), ['8px', '12px', '16px', '22px'], 'radii');
  eq(TOKENS.motion.slice(0, 3).map(t => v[t]), ['140ms', '240ms', '420ms'], 'durations');
  // every elevation is a hairline ring plus a soft shadow
  TOKENS.elevation.forEach(t => assert(/^0 0 0 1px rgba\(/.test(v[t]) && v[t].split('),').length >= 3, `${t} is not ring + two shadows: ${v[t]}`));
});
// colours, shadows and radii in the stylesheet come from the tokens; the few literal colours left are listed with their reason
const LITERAL_OK = [
  /^#intro/, // the intro paints before the app styles matter: its own light radial backdrop
  /^#welcome$/, // the welcome veil fades the map with the background colour at several alphas
  /^\.lb\b/ // map labels: a near-opaque white tablet keeps the name readable over the 3D city
];
test('ds: colours, shadows and radii come from the tokens', async open => {
  const { page } = await open(); await ready(page);
  const bad = await page.evaluate(OK => {
    const ok = OK.map(s => new RegExp(s)), out = [];
    const lit = /#[0-9a-f]{3,8}\b|rgba?\(/i;
    const walk = rules => [...rules].forEach(r => {
      if (r.cssRules && !r.selectorText) return walk(r.cssRules);
      if (!r.style || r.selectorText === ':root' || /^:root\[/.test(r.selectorText)) return;
      const sel = r.selectorText;
      for (const p of r.style) {
        const val = r.style.getPropertyValue(p);
        if (/^--/.test(p)) continue;
        if (/color|background|border|outline|fill|stroke|shadow/.test(p) && lit.test(val.replace(/var\([^)]*\)/g, '')) && !ok.some(x => x.test(sel))) out.push(`${sel} { ${p}: ${val} }`);
        if (p === 'box-shadow' && val !== 'none' && !/var\(--/.test(val)) out.push(`${sel} { box-shadow: ${val} }`);
        if (/radius/.test(p) && /\d/.test(val) && !/var\(--|^0|50%|999px|^[1-6]px$/.test(val)) out.push(`${sel} { ${p}: ${val} }`);
      }
    });
    // the font's own stylesheet comes from another site and cannot be read: only the app's rules count
    [...document.styleSheets].forEach(s => { let rs = null; try { rs = s.cssRules; } catch (e) { return; } walk(rs); });
    return [...new Set(out)];
  }, LITERAL_OK.map(r => r.source));
  eq(bad, [], 'literal values outside the tokens');
});
// every control reached with Tab shows a focus ring that no scrolling box clips
async function tabWalk(page, max) {
  await page.evaluate(() => { document.activeElement && document.activeElement.blur(); window.scrollTo(0, 0); });
  const seen = [], bad = [];
  for (let n = 0; n < max; n++) {
    await page.keyboard.press('Tab');
    const r = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return null;
      if (!el.__tw) el.__tw = (window.__tw = (window.__tw || 0) + 1);
      const name = el.__tw + ':' + el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (el.dataset.act ? `[${el.dataset.act}]` : el.className && typeof el.className === 'string' ? '.' + el.className.split(' ')[0] : '');
      const cs = getComputedStyle(el), w = parseFloat(cs.outlineWidth) || 0, off = parseFloat(cs.outlineOffset) || 0;
      const ring = cs.outlineStyle !== 'none' && w >= 2 && !/rgba\(\d+, \d+, \d+, 0\)|transparent/.test(cs.outlineColor);
      const b = el.getBoundingClientRect(), e = Math.max(0, off + w);
      const R = { l: b.left - e, t: b.top - e, r: b.right + e, b: b.bottom + e };
      let clip = null;
      for (let a = el.parentElement; a && a !== document.documentElement; a = a.parentElement) {
        const s = getComputedStyle(a);
        if (s.overflowX === 'visible' && s.overflowY === 'visible') continue;
        const q = a.getBoundingClientRect(), L = q.left + a.clientLeft, T = q.top + a.clientTop;
        // an edge counts only where the ring lies inside the box's scrolled view
        if (R.l < L - 0.5 || R.t < T - 0.5 || R.r > L + a.clientWidth + 0.5 || R.b > T + a.clientHeight + 0.5) { clip = (a.id ? '#' + a.id : '.' + a.className.split(' ')[0]); break; }
      }
      return { name, ring, clip, size: b.width > 0 && b.height > 0 };
    });
    if (!r) continue;
    if (seen.includes(r.name)) { if (r.name === seen[0]) break; continue; }
    seen.push(r.name);
    if (!r.ring) bad.push(r.name + ': no ring');
    else if (r.clip) bad.push(r.name + ': ring clipped by ' + r.clip);
  }
  return { seen, bad };
}
test('ds: focus ring on keyboard focus', async open => {
  const { page } = await open(); await ready(page);
  const views = { city: () => {}, rank: () => document.querySelector('[data-act="tab:rank"]').click(), district: () => UT.selectD(2) };
  for (const [v, go] of Object.entries(views)) {
    await page.evaluate(go); await page.waitForTimeout(700);
    const { seen, bad } = await tabWalk(page, 90);
    assert(seen.length >= 12, `${v}: only ${seen.length} controls reached: ${seen}`);
    assert(seen.some(s => /cityBtn/.test(s)) && seen.some(s => /lens:/.test(s)), `${v}: pills and lens buttons reached: ${seen}`);
    eq(bad, [], `${v}: controls without a visible ring`);
  }
});
test('ds: section heads are sentence-case titles, not small capitals', async open => {
  const { page } = await open(); await ready(page);
  const heads = () => page.$$eval('#pbody h2', hs => hs.map(h => { const s = getComputedStyle(h); return { t: h.textContent.trim().slice(0, 30), tt: s.textTransform, ls: parseFloat(s.letterSpacing) || 0, fs: parseFloat(s.fontSize), fw: +s.fontWeight }; }));
  for (const go of [() => {}, () => UT.selectD(1)]) {
    await page.evaluate(go); await page.waitForTimeout(500);
    const hs = await heads();
    assert(hs.length >= 1, 'no section heads');
    hs.forEach(h => assert(h.tt === 'none' && Math.abs(h.ls) < 0.5 && h.fs >= 13 && h.fw >= 600, 'not a sentence-case title: ' + JSON.stringify(h)));
  }
});
test('rank: active column marked and arrow shown', async open => {
  const { page } = await openRank(open);
  const st = () => page.evaluate(() => {
    const on = document.querySelector('.rank th button.on'), k = on && on.closest('th').dataset.k;
    const ths = [...document.querySelectorAll('.rank th[data-k]')];
    const arrow = th => +getComputedStyle(th.querySelector('.sa')).opacity;
    const col = () => [...document.querySelectorAll('.rank tbody tr')].map(tr => [...tr.querySelectorAll('td.mv')].map(td => td.classList.contains('on')));
    return { k, tint: on && getComputedStyle(on).backgroundColor, arrows: ths.map(th => [th.dataset.k, arrow(th)]), col: col() };
  });
  let s = await st();
  eq(s.k, 'idx', 'index column active by default');
  assert(s.tint && !/rgba\(0, 0, 0, 0\)|transparent/.test(s.tint), 'active header tinted: ' + s.tint);
  eq(s.arrows.filter(a => a[1] > 0.9).map(a => a[0]), ['idx'], 'arrow only on the active column');
  await page.click('[data-act="rsort:green"]'); await page.waitForTimeout(400);
  s = await st();
  eq(s.k, 'green', 'green active');
  eq(s.arrows.filter(a => a[1] > 0.9).map(a => a[0]), ['green'], 'arrow follows');
  // green is the second metric column: its cells, and only they, are marked in every row
  s.col.forEach((r, i) => eq(r, [false, true, false, false, false], `row ${i} marked cells`));
  await page.hover('th[data-k="transit"] button'); await page.waitForTimeout(400);
  s = await st();
  assert(s.arrows.find(a => a[0] === 'transit')[1] > 0.3, 'hovered column shows its arrow: ' + JSON.stringify(s.arrows));
});
test('rank: row hover highlights the district on the map', async open => {
  const { page } = await openRank(open);
  const hov = () => page.evaluate(() => ({ d: UT.E.hoverD, mesh: !!UT.E.hovMesh }));
  const ids = await page.$$eval('.rank tbody tr', trs => trs.map(tr => +tr.dataset.act.split(':')[1]));
  for (const i of [ids[0], ids[3]]) {
    await page.hover(`.rank tr[data-act="pick:${i}"] td.nm`); await page.waitForTimeout(150);
    eq(await hov(), { d: i, mesh: true }, `row ${i} hovered`);
  }
  await page.hover('.ph h1'); await page.waitForTimeout(150);
  eq(await hov(), { d: -1, mesh: false }, 'left the rows');
  // the bars on the city card do the same
  await page.click('[data-act="tab:city"]'); await page.waitForTimeout(500);
  await page.hover(`.bars button[data-act="pick:${ids[1]}"]`); await page.waitForTimeout(150);
  eq(await hov(), { d: ids[1], mesh: true }, 'bar hovered');
});
test('rank: the chosen district row is marked', async open => {
  const { page } = await open(); await ready(page);
  await page.evaluate(() => UT.selectD(4)); await page.waitForTimeout(300);
  await page.click('[data-act="tab:rank"]'); await page.waitForTimeout(500);
  eq(await page.$$eval('.rank tr.cur', trs => trs.map(tr => tr.dataset.act)), ['pick:4'], 'marked rows');
});
test('ui: district hero shows ring, name, rank and a verdict against the city', async open => {
  const { page } = await open(); await ready(page);
  await page.evaluate(() => UT.selectD(1)); await page.waitForTimeout(1000);
  const h = await page.evaluate(() => {
    const q = s => document.querySelector('.hero ' + s), d = UT.CITY.ds[1], m = UT.CITY.ds.reduce((s, x) => s + x.idx, 0) / UT.CITY.ds.length;
    return { ring: !!q('.ring'), name: q('h1') && q('h1').textContent, rank: q('.rk') && q('.rk').textContent, vs: q('.vs') && q('.vs').textContent, delta: Math.round(d.idx - m) };
  });
  assert(h.ring && h.name && /из 7/.test(h.rank || ''), 'hero parts: ' + JSON.stringify(h));
  assert(h.vs && h.vs.includes(String(Math.abs(h.delta))) && /средн/.test(h.vs), 'verdict against the city mean: ' + JSON.stringify(h));
});
test('ui: the chosen lens is a raised pill on a sunken track', async open => {
  const { page } = await open(); await ready(page);
  const s = await page.evaluate(() => {
    const seg = getComputedStyle(document.querySelector('#lens .seg')), ind = getComputedStyle(document.querySelector('#lens .sind')), on = getComputedStyle(document.querySelector('#lens .seg [aria-selected="true"]'));
    const root = getComputedStyle(document.documentElement), hex = c => { const e = document.createElement('i'); e.style.color = c; document.body.append(e); const v = getComputedStyle(e).color; e.remove(); return v; };
    return { track: seg.backgroundColor, sunken: hex(root.getPropertyValue('--sunken')), pill: ind.backgroundColor, paper: hex(root.getPropertyValue('--paper')), shadow: ind.boxShadow, weight: +on.fontWeight };
  });
  eq(s.track, s.sunken, 'track colour');
  eq(s.pill, s.paper, 'pill colour');
  assert(s.shadow !== 'none' && s.weight >= 600, 'raised pill with a strong label: ' + JSON.stringify(s));
});
test('ui: tab and lens indicators slide with transform only', async open => {
  const { page } = await open(); await ready(page);
  const tp = await page.evaluate(() => ['#tabs .tind', '#lens .sind'].map(s => getComputedStyle(document.querySelector(s)).transitionProperty));
  tp.forEach(t => assert(!/width|height|left|top/.test(t), 'layout transition: ' + t));
  await page.evaluate(() => UT.setLens('green'));
  await settle(page, '#lens .sind');
  const [dx, dw] = await indGap(page, '#lens .sind', '#lens .seg [aria-selected="true"]', false);
  assert(dx <= 2 && dw <= 2, `lens indicator off by ${dx}/${dw}`);
});
test('ds: top bar shows which panel is open', async open => {
  const { page } = await open(); await ready(page);
  const st = () => page.evaluate(() => { const b = document.querySelector('#bAsk'); return { exp: b.getAttribute('aria-expanded'), bg: getComputedStyle(b).backgroundColor }; });
  const off = await st();
  eq(off.exp, 'false', 'chat button collapsed');
  await page.evaluate(() => UT.toggleChat(true));
  await settle(page, '#bAsk');
  const on = await st();
  eq(on.exp, 'true', 'chat button expanded');
  assert(on.bg !== off.bg, 'pressed chat button looks different: ' + JSON.stringify([off, on]));
});

// ---------------- UrbanTwin 4: responsive layout ----------------
const LAYOUTS = [['1920×1080', 1920, 1080, false], ['1366×768', 1366, 768, false], ['768×1024 touch', 768, 1024, true], ['390×844 touch', 390, 844, true], ['360×800 touch', 360, 800, true], ['844×390 touch (phone sideways)', 844, 390, true]];
// waits until every finite animation and transition has finished, then two frames for the resize observers
async function calm(page) {
  await page.waitForFunction(() => document.getAnimations().every(a => a.playState !== 'running' || a.effect.getComputedTiming().endTime === Infinity), null, { timeout: 10000 });
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
}
// what is wrong on screen right now: sideways scroll, fixed parts that overlap or leave the screen, a cut city name, small touch targets
function layoutProblems(page, touch) {
  return page.evaluate(touch => {
    const out = [], W = innerWidth, H = innerHeight, R = e => e.getBoundingClientRect();
    const vis = el => { if (!el || !el.getClientRects().length) return false; for (let e = el; e; e = e.parentElement) { const cs = getComputedStyle(e); if (cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity === 0) return false; } return true; };
    const name = e => (e.id ? '#' + e.id : e.tagName.toLowerCase() + (typeof e.className === 'string' && e.className.trim() ? '.' + e.className.trim().split(/\s+/)[0] : '')) + (e.dataset && e.dataset.act ? `[${e.dataset.act}]` : '');
    if (document.documentElement.scrollWidth > W + 1 || document.body.scrollWidth > W + 1) out.push(`page scrolls sideways: ${document.documentElement.scrollWidth} > ${W}`);
    const groups = {
      top: [...document.querySelectorAll('#top > *')].filter(e => vis(e) && e.offsetWidth > 0),
      panel: [document.querySelector('#panel')].filter(vis),
      lens: [document.querySelector('#lens .lbox')].filter(vis),
      mapbtns: [...document.querySelectorAll('#mapbtns button')].filter(vis),
    };
    const keys = Object.keys(groups);
    for (let i = 0; i < keys.length; i++) for (let j = i + 1; j < keys.length; j++) for (const a of groups[keys[i]]) for (const b of groups[keys[j]]) {
      const A = R(a), B = R(b), x = Math.min(A.right, B.right) - Math.max(A.left, B.left), y = Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top);
      if (x > 0.5 && y > 0.5) out.push(`${name(a)} overlaps ${name(b)} by ${x.toFixed(0)}×${y.toFixed(0)}`);
    }
    // the phone sheet may hang below the screen edge on purpose; nothing else may leave the screen
    for (const k of keys) for (const e of groups[k]) {
      const A = R(e);
      if (A.left < -0.5 || A.right > W + 0.5 || A.top < -0.5 || (k !== 'panel' && A.bottom > H + 0.5)) out.push(`${name(e)} leaves the screen: ${[A.left, A.top, A.right, A.bottom].map(Math.round)}`);
    }
    for (const s of ['#top', '#pbody', '#pbody .scroll', '#lens .lbox', '#lens .seg']) { const e = document.querySelector(s); if (e && vis(e) && e.scrollWidth > e.clientWidth + 1) out.push(`${s} scrolls sideways: ${e.scrollWidth} > ${e.clientWidth}`); }
    const cn = document.querySelector('#cityName');
    if (cn && vis(cn) && cn.scrollWidth > cn.clientWidth + 1) out.push(`city name cut: ${cn.scrollWidth} > ${cn.clientWidth}`);
    if (touch) for (const e of document.querySelectorAll('button, a[href], input, select, textarea, [data-act], [tabindex="0"]')) {
      // map labels are exempt: the district shape under each label picks the same district and is much larger
      if (e.closest('#labels') || !vis(e)) continue;
      const A = R(e);
      if (A.right <= 0 || A.left >= W || A.bottom <= 0 || A.top >= H) continue;
      // a control under something else (the phone chat, an open menu, the edge of a scrolled list) is not a target right now
      const t = document.elementFromPoint(Math.min(Math.max((A.left + A.right) / 2, 0), W - 1), Math.min(Math.max((A.top + A.bottom) / 2, 0), H - 1));
      if (!t || !(t === e || e.contains(t))) continue;
      if (A.width < 39.5 || A.height < 39.5) out.push(`small touch target ${name(e)} ${A.width.toFixed(0)}×${A.height.toFixed(0)}`);
    }
    return out;
  }, touch);
}
// tablets keep the lens names: every label shown in full
function lensLabelProblems(page) {
  return page.evaluate(() => [...document.querySelectorAll('#lens .seg button')].flatMap(b => {
    const s = b.querySelector('span'), r = s.getBoundingClientRect();
    return r.width > 8 && s.scrollWidth <= s.clientWidth + 1 && b.scrollWidth <= b.clientWidth + 1 ? [] : [`lens label "${s.textContent}" hidden or cut (${Math.round(r.width)} px)`];
  }));
}
for (const [tag, w, h, touch] of LAYOUTS) for (const lang of ['ru', 'kk']) test(`layout: ${tag}${lang === 'ru' ? '' : ' in Kazakh'} no overflow and no overlap`, async open => {
  const { page } = await open({ viewport: { width: w, height: h }, touch, lang }); await ready(page);
  await page.evaluate(() => document.fonts.ready);
  const phone = w < 760, tablet = w >= 760 && w < 1100 && h > 500, bad = [];
  const look = async (st, labels) => {
    await calm(page);
    (await layoutProblems(page, touch)).forEach(p => bad.push(`${st}: ${p}`));
    if (labels) (await lensLabelProblems(page)).forEach(p => bad.push(`${st}: ${p}`));
  };
  await look('city', tablet);
  await page.click('#cityBtn'); await look('city menu');
  await page.keyboard.press('Escape');
  await page.click('#bSearch'); await page.fill('#sq', 'ул'); await look('search');
  await page.keyboard.press('Escape');
  await page.evaluate(() => UT.selectD(4)); await look('district', tablet);
  if (phone) await page.evaluate(() => UT.setSheet('half'));
  await page.click('[data-act="tab:rank"]'); await look('ranking', tablet);
  if (phone) await page.evaluate(() => UT.setSheet('full'));
  await page.click('[data-act="tab:ana"]'); await look('analysis');
  await page.evaluate(() => UT.toggleChat(true)); await look('chat');
  eq(bad, [], `layout problems at ${tag}`);
});
test('layout: the card is wider on big screens and stays narrow on tablets', async open => {
  const W = {};
  for (const [w, h, touch] of [[1920, 1080, false], [1366, 768, false], [1024, 768, true], [768, 1024, true]]) {
    const env = await open({ viewport: { width: w, height: h }, touch }); await ready(env.page);
    const pw = () => env.page.$eval('#panel', e => Math.round(e.getBoundingClientRect().width));
    await calm(env.page); const city = await pw();
    await env.page.click('[data-act="tab:rank"]'); await calm(env.page);
    W[w] = { city, rank: await pw() };
    await env.ctx.close();
  }
  assert(W[1920].city > W[1366].city, 'wider card at 1920: ' + JSON.stringify(W));
  assert(W[768].city < W[1366].city && W[1024].city === W[768].city, 'narrower card on tablets: ' + JSON.stringify(W));
  assert(W[768].rank === W[768].city && W[1024].rank === W[1024].city, 'the ranking keeps the tablet card: ' + JSON.stringify(W));
  assert(W[1366].rank > W[1366].city, 'the ranking widens the laptop card: ' + JSON.stringify(W));
});
test('layout: the city title stays on one line on tablets and phones', async open => {
  for (const [w, h] of [[768, 1024], [1024, 768], [390, 844], [360, 800]]) {
    const env = await open({ viewport: { width: w, height: h }, touch: true }); await ready(env.page);
    if (w < 760) await env.page.evaluate(() => UT.setSheet('half'));
    await calm(env.page);
    const lines = await env.page.evaluate(() => { const r = document.createRange(); r.selectNodeContents(document.querySelector('#pbody .ph h1')); return new Set([...r.getClientRects()].map(q => Math.round(q.top))).size; });
    await env.ctx.close();
    eq(lines, 1, `title lines at ${w}`);
  }
});
test('rank: a district card highlights as one piece on hover', async open => {
  const { page } = await openRank(open, { viewport: { width: 900, height: 800 } });
  await calm(page);
  await page.hover('.rank tbody tr:nth-child(3) td.nm');
  await calm(page);
  const s = await page.evaluate(() => {
    const tr = document.querySelector('.rank tbody tr:nth-child(3)'), bg = e => getComputedStyle(e).backgroundColor;
    const hex = c => { const e = document.createElement('i'); e.style.color = c; document.body.append(e); const v = getComputedStyle(e).color; e.remove(); return v; };
    return { row: bg(tr), name: bg(tr.querySelector('td.nm')), idx: bg(tr.querySelector('td.ixc')), sunken: hex(getComputedStyle(document.documentElement).getPropertyValue('--sunken')) };
  });
  eq(s.row, s.sunken, 'hovered card');
  eq([s.name, s.idx], ['rgba(0, 0, 0, 0)', 'rgba(0, 0, 0, 0)'], 'cells inside the card stay clear');
});
test('ds: row numbers keep 4.5:1 contrast on the chosen and the hovered row', async open => {
  const contrast = page => page.evaluate(() => {
    const lin = v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    const lum = c => { const [r, g, b] = c.match(/[\d.]+/g).slice(0, 3).map(v => lin(+v / 255)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const cr = (a, b) => { const x = lum(a), y = lum(b); return +((Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)).toFixed(2); };
    // the row number: its own cell on laptops, the line before the name in the card list
    const num = tr => { const rn = tr.querySelector('td.rn'), card = getComputedStyle(rn).display === 'none', el = card ? tr.querySelector('td.nm') : rn;
      const bg = [el, tr].map(e => getComputedStyle(e).backgroundColor).find(c => !/rgba\(0, 0, 0, 0\)/.test(c)) || 'rgb(255, 255, 255)';
      return cr(getComputedStyle(el, card ? '::before' : null).color, bg); };
    return { cur: num(document.querySelector('.rank tr.cur')), hov: num(document.querySelector('.rank tbody tr:hover')) };
  });
  for (const vp of [{ width: 1440, height: 900 }, { width: 900, height: 800 }]) {
    const env = await open({ viewport: vp }); await ready(env.page);
    await env.page.evaluate(() => UT.selectD(4));
    await env.page.click('[data-act="tab:rank"]'); await calm(env.page);
    await env.page.hover('.rank tbody tr:not(.cur) td.nm'); await calm(env.page);
    const c = await contrast(env.page);
    await env.ctx.close();
    assert(c.cur >= 4.5 && c.hov >= 4.5, `row number contrast at ${vp.width}: ${JSON.stringify(c)}`);
  }
});

// ---------- Round 3: Kazakh ----------
const { ruOnly } = require('./i18n.cjs');
test('lang: the menu switches to Kazakh and remembers it', async open => {
  const { page, errors } = await open();
  await ready(page);
  eq(await page.textContent('#bLang'), 'RU', 'the button shows the current language');
  await page.click('#bLang');
  eq(await page.$$eval('#langMenu [role="menuitemradio"]', b => b.map(x => [x.textContent, x.getAttribute('aria-checked'), x.lang])),
    [['Қазақша', 'false', 'kk'], ['Русский', 'true', 'ru'], ['English', 'false', 'en']], 'menu');
  eq(await page.getAttribute('#bLang', 'aria-expanded'), 'true', 'expanded');
  await page.click('#langMenu [data-act="lang:kk"]');
  await page.waitForTimeout(200);
  eq(await page.evaluate(() => [document.documentElement.lang, document.querySelector('#bLang').textContent, document.querySelector('#cityName').textContent, document.querySelector('#langMenu').hidden, document.querySelector('#bLang').getAttribute('aria-expanded')]),
    ['kk', 'KZ', 'Өскемен', true, 'false'], 'Kazakh after the choice');
  assert((await page.textContent('#tabs')).includes('Қала'), 'tabs in Kazakh');
  eq(await page.evaluate(() => JSON.parse(localStorage.getItem('urbantwin2.prefs')).lang), 'kk', 'saved');
  eq(errors, [], 'no errors');
});
test('lang: the menu closes with Escape and a click outside', async open => {
  const { page } = await open();
  await ready(page);
  await page.click('#bLang');
  await page.keyboard.press('Escape');
  assert(await page.$eval('#langMenu', m => m.hidden), 'Escape closes');
  await page.click('#bLang');
  await page.mouse.click(700, 500);
  assert(await page.$eval('#langMenu', m => m.hidden), 'a click outside closes');
  eq(await page.evaluate(() => UT.S.lang), 'ru', 'language unchanged');
});
test('lang: a browser set to Kazakh opens in Kazakh, a Russian one in Russian', async open => {
  const a = await open({ lang: null, locale: 'kk-KZ' });
  await ready(a.page);
  eq(await a.page.evaluate(() => [UT.S.lang, document.documentElement.lang]), ['kk', 'kk'], 'Kazakh browser');
  await a.ctx.close();
  const b = await open({ lang: null, locale: 'ru-RU' });
  await ready(b.page);
  eq(await b.page.evaluate(() => UT.S.lang), 'ru', 'Russian browser');
});
test('lang: no Russian text is left in Kazakh', async open => {
  const RU = ruOnly(), bad = new Set();
  const look = async (page, st) => {
    await page.waitForTimeout(250);
    const found = await page.evaluate(RU => {
      const t = [document.body.innerText];
      for (const e of document.querySelectorAll('[aria-label],[title],[placeholder]')) if (e.getClientRects().length) t.push(e.getAttribute('aria-label') || '', e.getAttribute('title') || '', e.getAttribute('placeholder') || '');
      const all = t.join('\n');
      return RU.filter(r => all.includes(r));
    }, RU);
    found.forEach(f => bad.add(`${st}: ${f}`));
  };
  const w = await open({ first: true, lang: 'kk' });
  await w.page.waitForTimeout(1500);
  await look(w.page, 'welcome');
  await w.ctx.close();
  const { page } = await open({ lang: 'kk' });
  await ready(page);
  await look(page, 'city');
  for (const k of ['pm', 'lst', 'green', 'transit']) { await page.evaluate(k => UT.setLens(k), k); await look(page, 'lens ' + k); }
  await page.evaluate(() => UT.setLens('idx'));
  await page.evaluate(() => UT.selectD(3)); await look(page, 'district');
  await page.click('[data-act="tab:rank"]'); await look(page, 'ranking');
  await page.click('[data-act="tab:ana"]'); await look(page, 'analysis');
  await page.click('[data-act="tab:data"]'); await look(page, 'data');
  await page.evaluate(() => UT.toggleChat(true)); await look(page, 'chat');
  await page.evaluate(() => UT.askAI('Қай жерде ең нашар?')); await page.waitForTimeout(1500); await look(page, 'chat answer');
  await page.evaluate(() => UT.toggleChat(false));
  await page.click('#bSearch'); await look(page, 'search');
  await page.keyboard.press('Escape');
  await page.evaluate(() => UT.startShow()); await page.waitForTimeout(800); await look(page, 'show');
  eq([...bad], [], 'Russian left in Kazakh');
});
test('lang: the local analyst understands Kazakh questions', async open => {
  const { page } = await open({ lang: 'kk' });
  await ready(page);
  const ask = q => page.evaluate(q => UT.aiLocal(q), q);
  const worst = await ask('Қай жерде ең нашар?'), corr = await ask('Жасыл желек пен ыстық арасында байланыс бар ма?'), plan = await ask('Орталыққа не көмектеседі?');
  assert(/Мәселе/.test(worst.html || worst.text || ''), 'worst districts answer: ' + JSON.stringify(worst).slice(0, 200));
  assert(/байланыс/.test(corr.html || corr.text || ''), 'correlation answer: ' + JSON.stringify(corr).slice(0, 200));
  assert(/Шаралар|шара/.test(plan.html || plan.text || ''), 'plan answer: ' + JSON.stringify(plan).slice(0, 200));
});
test('lang: Kazakh numbers use a decimal comma and a space between thousands', async open => {
  const { page } = await open({ lang: 'kk' });
  await ready(page);
  await page.evaluate(() => UT.selectD(0));
  await page.waitForTimeout(400);
  const t = await page.evaluate(() => document.querySelector('#pbody').innerText);
  assert(/\d,\d/.test(t), 'a decimal comma in the card: ' + t.slice(0, 300));
  assert(!/(?<!PM)\d\.\d/.test(t), 'no decimal point in the card: ' + (t.match(/.{0,20}(?<!PM)\d\.\d.{0,20}/) || [''])[0]);
  await page.click('[data-act="tab:city"]').catch(() => {});
  await page.evaluate(() => UT.renderAll());
  const c = await page.evaluate(() => document.querySelector('#pbody').innerText);
  assert(!/\d,\d{3}\b/.test(c.replace(/\d,\d(?!\d\d)/g, '')), 'no comma between thousands: ' + (c.match(/.{0,20}\d,\d{3}.{0,20}/) || [''])[0]);
});

// ---------- Round 3: design ----------
const rgbOf = s => (s.match(/\d+(\.\d+)?/g) || []).slice(0, 3).map(Number);
const lumOf = c => { const [r, g, b] = c.map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const crOf = (a, b) => { const x = lumOf(a), y = lumOf(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
test('design: map labels are tablets with a value chip in the district colour', async open => {
  const { page } = await open();
  await ready(page);
  await page.waitForTimeout(400);
  const L = await page.evaluate(() => [...document.querySelectorAll('#labels .lb')].map(l => {
    const i = l.querySelector('i'), d = UT.CITY.ds[+l.dataset.act.split(':')[1]];
    return { idx: d.idx, bg: getComputedStyle(l).backgroundColor, chip: i && getComputedStyle(i).backgroundColor, ink: i && getComputedStyle(i).color, txt: i && i.textContent };
  }));
  eq(L.length, 7, 'seven labels');
  for (const l of L) {
    assert(l.chip, 'a value chip on every label');
    assert(rgbOf(l.bg).every(v => v > 235) && !/rgba\(.*, 0\)/.test(l.bg), 'a light tablet behind the name: ' + l.bg);
    assert(crOf(rgbOf(l.ink), rgbOf(l.chip)) >= 4.5, `chip text readable: ${l.ink} on ${l.chip}`);
  }
  const best = L.reduce((a, b) => (b.idx > a.idx ? b : a)), worst = L.reduce((a, b) => (b.idx < a.idx ? b : a));
  const [br, bg, bb] = rgbOf(best.chip), [wr, wg, wb] = rgbOf(worst.chip);
  assert(bg > br && bb > br, 'the most comfortable district has a teal chip: ' + best.chip);
  assert(wr > wg && wr > wb, 'the least comfortable district has a clay chip: ' + worst.chip);
});
test('design: the land around the city fades into the page background', async open => {
  const { page } = await open();
  await ready(page);
  await page.waitForTimeout(1500);
  const r = await page.evaluate(() => {
    const E = UT.E, c = E.U.rc.value, W = innerWidth, H = innerHeight, gl = E.R.getContext(), dpr = E.R.getPixelRatio();
    const pick = (x, y) => { E.R.render(E.scene, E.cam); const b = new Uint8Array(4); gl.readPixels(Math.round(x * dpr), Math.round(gl.drawingBufferHeight - y * dpr), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, b); return [b[0], b[1], b[2]]; };
    const scr = (x, z) => { const v = new THREE.Vector3(x, UT.hT(x, z), z).project(E.cam); return [(v.x * 0.5 + 0.5) * W, (-v.y * 0.5 + 0.5) * H, v.z]; };
    // a point of land at least the full fade away from the city (by the field the map uses), on screen and clear of the bars
    const T = E.focusTex.image, fb = E.U.fb.value, fw = T.width / fb.z * fb.z, fx = (x, z) => { const u = (x - fb.x) * fb.z, v = (z - fb.y) * fb.w; return u <= 0 || v <= 0 || u >= 1 || v >= 1 ? 255 : T.data[Math.floor(v * T.height) * T.width + Math.floor(u * T.width)]; };
    const span = 1 / fb.z, x0 = fb.x - span * 0.5, z0 = fb.y - span * 0.5;
    let far = null, best = 1e9;
    for (let i = 0; i <= 60; i++) for (let j = 0; j <= 60; j++) {
      const x = x0 + (i / 60) * span * 2, z = z0 + (j / 60) * (1 / fb.w) * 2;
      if (fx(x, z) < 255) continue;
      const [sx, sy, sz] = scr(x, z);
      if (sz >= 1 || sx < 460 || sx > W - 90 || sy < 90 || sy > H - 120) continue;
      const dc = Math.hypot(sx - W * 0.6, sy - H * 0.5);
      if (dc < best) { best = dc; far = [sx, sy]; }
    }
    const [cx, cy] = scr(c.x, c.y);
    return { far: far && pick(far[0], far[1]), at: far, city: pick(cx, cy) };
  });
  assert(r.far, 'a point far outside the city is on screen');
  const bg = [238, 240, 236], dist = p => Math.hypot(p[0] - bg[0], p[1] - bg[1], p[2] - bg[2]);
  assert(dist(r.far) < 14, `far land close to the background: ${r.far} at ${r.at.map(Math.round)}`);
  assert(dist(r.city) > 14, `the city itself keeps its colours: ${r.city}`);
});
test('design: Ask AI is the one filled button in the top bar', async open => {
  const { page } = await open();
  await ready(page);
  const r = await page.evaluate(() => ['#bAsk', '#bSearch', '#bShow', '#bShare', '#bLang'].map(s => { const e = document.querySelector(s), cs = getComputedStyle(e); return [s, cs.backgroundColor, cs.color, getComputedStyle(e.querySelector('.i') || e).color]; }));
  const [, abg, afg, aic] = r[0];
  assert(lumOf(rgbOf(abg)) < 0.08, 'Ask AI is filled dark: ' + abg);
  assert(crOf(rgbOf(afg), rgbOf(abg)) >= 4.5 && crOf(rgbOf(aic), rgbOf(abg)) >= 3, `Ask AI text and icon read on it: ${afg}, ${aic} on ${abg}`);
  for (const [s, bg] of r.slice(1)) assert(lumOf(rgbOf(bg)) > 0.8, `${s} stays light: ${bg}`);
});
test('design: the district score sits on a plate tinted with its comfort colour', async open => {
  const { page } = await open();
  await ready(page);
  const plate = async i => { await page.evaluate(i => UT.selectD(i), i); await page.waitForTimeout(250); return page.$eval('.score', e => getComputedStyle(e).backgroundColor); };
  const ds = await page.evaluate(() => UT.CITY.ds.map(d => d.idx));
  const best = ds.indexOf(Math.max(...ds)), worst = ds.indexOf(Math.min(...ds));
  const [br, bg, bb] = rgbOf(await plate(best)), [wr, wg, wb] = rgbOf(await plate(worst));
  assert(!(br > 250 && bg > 250 && bb > 250) && bg > br && bb > br, `a teal plate for the most comfortable: ${[br, bg, bb]}`);
  assert(!(wr > 250 && wg > 250 && wb > 250) && wr > wg && wr > wb, `a clay plate for the least comfortable: ${[wr, wg, wb]}`);
});
test('design: the welcome card never slides under the top bar', async open => {
  const bad = [];
  for (const lang of ['kk', 'ru']) for (const o of [{ mobile: true }, { viewport: { width: 360, height: 640 }, touch: true }, { viewport: { width: 1366, height: 768 } }]) {
    const { page, ctx } = await open({ first: true, lang, ...o });
    await page.waitForSelector('#welcome:not([hidden]) .wcard');
    await page.waitForTimeout(1200);
    const r = await page.evaluate(() => {
      const bar = Math.max(...[...document.querySelectorAll('#top > *')].filter(e => e.offsetWidth && getComputedStyle(e).visibility !== 'hidden').map(e => e.getBoundingClientRect().bottom));
      const c = document.querySelector('.wcard').getBoundingClientRect(), w = document.querySelector('#welcome');
      w.scrollTop = 0;
      return { bar: Math.round(bar), card: Math.round(document.querySelector('.wcard').getBoundingClientRect().top), w: innerWidth, h: innerHeight };
    });
    if (r.card < r.bar) bad.push(`${lang} ${r.w}×${r.h}: card top ${r.card} above the bar's bottom ${r.bar}`);
    await ctx.close();
  }
  eq(bad, [], 'welcome under the top bar');
});

// ---------- Round 4: the whole city, the idle tour, the phone sheet ----------
// where every district centre lands on screen, and the map area left clear by the bars, the card and the sheet
const cityOnScreen = page => page.evaluate(() => {
  const E = UT.E, W = innerWidth, H = innerHeight, off = UT.E && window.__off ? window.__off : null;
  const top = document.querySelector('#top').getBoundingClientRect().bottom, lens = document.querySelector('#lens').getBoundingClientRect();
  const phone = innerWidth < 760, pr = document.querySelector('#panel').getBoundingClientRect();
  const area = phone ? { l: 0, r: W, t: top, b: lens.top } : { l: pr.right, r: W, t: top, b: lens.top };
  const pts = UT.CITY.ds.map(d => { const v = new THREE.Vector3(d.cen[0], UT.hT(d.cen[0], d.cen[1]), d.cen[1]).project(E.cam); return [Math.round((v.x * 0.5 + 0.5) * W), Math.round((-v.y * 0.5 + 0.5) * H)]; });
  return { area, pts, out: pts.filter(([x, y]) => x < area.l || x > area.r || y < area.t || y > area.b), a: UT.camState().a };
});
for (const [tag, o] of [['phone', { mobile: true }], ['laptop', { viewport: { width: 1440, height: 900 } }]]) test(`tour: a city opens with the whole city in view, north up (${tag})`, async open => {
  const { page } = await open(o);
  await ready(page);
  await page.waitForTimeout(1800);
  // the test server has one city's data (Oskemen); a turned map is brought back with the home button
  for (const step of ['open', 'home']) {
    if (step === 'home') { await page.evaluate(() => { const s = UT.camState(); setCam({ ...s, a: 1.2, d: s.d * 0.4 }); }); await page.click('#mapbtns [data-act="home"]').catch(() => page.evaluate(() => UT.homeView(1))); await page.waitForTimeout(1800); }
    const r = await cityOnScreen(page);
    eq(r.out, [], `${step}: district centres outside the clear map area ${JSON.stringify(r.area)}`);
    assert(Math.abs(r.a) < 0.02, `${step}: north up, azimuth ${r.a}`);
  }
});
const tourOpen = async (open, o = {}, cfg = { entry: 300, lens: 900, long: 600000 }) => {
  const env = await open({ tour: true, ...o });
  await ready(env.page);
  await env.page.evaluate(c => UT.tourCfg(c), cfg);
  return env;
};
test('tour: an untouched city circles slowly and the layers take turns', async open => {
  const { page, errors } = await tourOpen(open);
  await page.waitForFunction(() => document.body.classList.contains('touring'), null, { timeout: 8000 });
  const a0 = await page.evaluate(() => UT.camState().a), seen = new Set([await page.evaluate(() => UT.S.lens)]);
  for (let i = 0; i < 8; i++) { await page.waitForTimeout(400); seen.add(await page.evaluate(() => UT.S.lens)); }
  const r = await page.evaluate(() => ({ rot: UT.E.ctl.autoRotate, a: UT.camState().a }));
  assert(r.rot && Math.abs(r.a - a0) > 0.01, `the camera circles: ${JSON.stringify({ a0, ...r })}`);
  assert(seen.size >= 3, 'layers take turns: ' + [...seen].join(','));
  eq(await page.evaluate(() => JSON.parse(localStorage.getItem('urbantwin2.prefs')).lens), 'idx', 'the tour does not overwrite the saved layer');
  eq(errors, [], 'no errors');
});
test('tour: a tap on the map stops it, turns the map north and picks no district', async open => {
  const { page } = await tourOpen(open);
  await page.waitForFunction(() => document.body.classList.contains('touring'), null, { timeout: 8000 });
  await page.waitForTimeout(1500);
  const p = await page.evaluate(() => { const c = UT.E.U.rc.value, v = new THREE.Vector3(c.x, UT.hT(c.x, c.y), c.y).project(UT.E.cam); return [(v.x * 0.5 + 0.5) * innerWidth, (-v.y * 0.5 + 0.5) * innerHeight]; });
  await page.mouse.click(p[0], p[1]);
  await page.waitForTimeout(1400);
  const r = await page.evaluate(() => ({ touring: document.body.classList.contains('touring'), rot: UT.E.ctl.autoRotate, lens: UT.S.lens, sel: UT.S.sel, a: UT.camState().a }));
  eq([r.touring, r.rot, r.lens, r.sel], [false, false, 'idx', -1], 'stopped, the layer restored, no district picked');
  assert(Math.abs(r.a) < 0.02, 'north up again: ' + r.a);
  await page.waitForTimeout(1500);
  assert(!(await page.evaluate(() => document.body.classList.contains('touring'))), 'it does not start again right away');
});
test('tour: after a long time untouched the camera pulls back and circles again', async open => {
  const { page } = await tourOpen(open, {}, { entry: 600000, lens: 900, long: 2500 });
  await page.mouse.click(700, 30);
  await page.evaluate(() => UT.selectD(2));
  await page.waitForTimeout(1500);
  const d0 = await page.evaluate(() => UT.camState().d);
  assert(!(await page.evaluate(() => document.body.classList.contains('touring'))), 'not yet');
  await page.waitForFunction(() => document.body.classList.contains('touring'), null, { timeout: 8000 });
  // the circling starts once the flight out has landed (slow frames here: wait for it rather than a fixed time)
  await page.waitForFunction(() => UT.E.ctl.autoRotate, null, { timeout: 15000 });
  const r = await page.evaluate(() => ({ sel: UT.S.sel, d: UT.camState().d, rot: UT.E.ctl.autoRotate }));
  assert(r.sel === -1 && r.rot && r.d > d0 * 1.5, `pulled back to the whole city and circling: ${JSON.stringify({ d0, ...r })}`);
});
test('tour: no tour with reduced motion, in the presentation or under the welcome', async open => {
  for (const [tag, o, act] of [['reduced motion', { reducedMotion: true }, null], ['presentation', {}, () => UT.startShow()], ['welcome', { first: true }, null]]) {
    const env = await open({ tour: true, ...o });
    if (o.first) await env.page.waitForFunction(() => window.UT && window.UT.ready(), null, { timeout: 60000 });
    else await ready(env.page);
    await env.page.evaluate(() => UT.tourCfg({ entry: 300, lens: 900, long: 600000 }));
    if (act) await env.page.evaluate(act);
    await env.page.waitForTimeout(2000);
    assert(!(await env.page.evaluate(() => document.body.classList.contains('touring'))), `no tour: ${tag}`);
    await env.ctx.close();
  }
});
// a finger on the phone screen (touch events through the browser's input pipeline, as on a real phone)
async function finger(page, x, y) {
  const cdp = await page.context().newCDPSession(page);
  const send = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
  await send('touchStart', [{ x, y }]);
  let cx = x, cy = y;
  return {
    async to(nx, ny, steps = 8, ms = 16) { for (let i = 1; i <= steps; i++) { await page.waitForTimeout(ms); await send('touchMove', [{ x: cx + ((nx - cx) * i) / steps, y: cy + ((ny - cy) * i) / steps }]); } cx = nx; cy = ny; },
    async up() { await send('touchEnd', []); await cdp.detach(); }
  };
}
// several fingers at once: each call names every finger that is on the glass; a finger left out has been lifted
async function hand(page) {
  const cdp = await page.context().newCDPSession(page);
  const send = (type, m) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: Object.entries(m).map(([id, p]) => ({ id: +id, x: p[0], y: p[1] })) });
  return {
    down: m => send('touchStart', m), move: m => send('touchMove', m), up: (m = {}) => send('touchEnd', m),
    // a pinch as a hand does it: the thumb rests, the other finger slides away from it
    async thumbPinch(steps = 14, ms = 16) {
      const T = [170, 380];
      await send('touchStart', { 1: T }); await page.waitForTimeout(20);
      await send('touchStart', { 1: T, 2: [215, 335] });
      for (let i = 1; i <= steps; i++) { await page.waitForTimeout(ms); await send('touchMove', { 1: T, 2: [215 + i * 9, 335 - i * 12] }); }
      await page.waitForTimeout(60);
    }
  };
}
const sheetBox = page => page.evaluate(() => ({ top: Math.round(document.querySelector('#panel').getBoundingClientRect().top), lens: Math.round(document.querySelector('#lens').getBoundingClientRect().bottom), sheet: UT.S.sheet }));
test('zoom: a pinch during the idle tour zooms in and stays there', async open => {
  const { page, errors } = await tourOpen(open, { mobile: true }, { entry: 300, lens: 60000, long: 600000 });
  await page.waitForFunction(() => document.body.classList.contains('touring') && UT.E.ctl.autoRotate, null, { timeout: 20000 });
  await page.waitForTimeout(2500);
  const d0 = await page.evaluate(() => UT.camState().d), h = await hand(page);
  await h.thumbPinch();
  const d1 = await page.evaluate(() => UT.camState().d);
  await h.up({ 1: [170, 380] }); await page.waitForTimeout(40); await h.up();
  await page.waitForTimeout(1500);
  const r = await page.evaluate(() => ({ d: UT.camState().d, a: UT.camState().a, sel: UT.S.sel, touring: document.body.classList.contains('touring') }));
  assert(Math.abs(r.a) < 0.03, 'the map turns back to north: ' + r.a);
  assert(d1 < d0 * 0.45, `the pinch zooms: ${Math.round(d0)} → ${Math.round(d1)}`);
  assert(r.d < d0 * 0.45, `and the map stays where the fingers left it: ${Math.round(d1)} → ${Math.round(r.d)} (the whole city is ${Math.round(d0)})`);
  eq([r.sel, r.touring, errors], [-1, false, []], 'no district picked, the tour over, no errors');
});
test('zoom: the tour never starts under a finger', async open => {
  const { page } = await tourOpen(open, { mobile: true }, { entry: 300, lens: 60000, long: 1500 });
  await page.waitForFunction(() => document.body.classList.contains('touring'), null, { timeout: 20000 });
  const h = await hand(page);
  // a finger is already on the glass when the next city opens, and stays there
  await h.down({ 1: [170, 350] });
  await page.evaluate(() => UT.switchCity('oskemen'));
  await page.waitForFunction(() => UT.ready() && UT.E.built && UT.E.U.rise.value > 0.99, null, { timeout: 60000 });
  for (let i = 0; i < 12; i++) { await page.waitForTimeout(200); await h.move({ 1: [170 + 6 * (i % 2), 350] }); assert(!(await page.evaluate(() => document.body.classList.contains('touring'))), `no tour while the finger is down (step ${i})`); }
  await h.up();
  await page.waitForFunction(() => document.body.classList.contains('touring'), null, { timeout: 20000 });
});
// drawing itself costs `ms` of the main thread (0: nothing), so the tests below judge the rules, not this computer
const fakeDraw = (page, ms) => page.evaluate(ms => { UT.E.R.render = () => { const t = performance.now(); while (performance.now() - t < ms); }; }, ms);
const cityBuilt = page => page.waitForFunction(() => UT.ready() && UT.E.built && UT.E.U.rise.value > 0.99 && !UT.E.R.shadowMap.autoUpdate, null, { timeout: 60000 });
test('zoom: a browser that gives 30 frames a second keeps the quality', async open => {
  // Low Power Mode on an iPhone does this: every frame comes after 33 ms however little there is to draw
  const { page } = await open({ mobile: true, init: () => {
    const q = new Map(); let id = 0;
    window.requestAnimationFrame = f => { q.set(++id, f); return id; };
    window.cancelAnimationFrame = i => q.delete(i);
    setInterval(() => { const now = performance.now(), fs = [...q.values()]; q.clear(); fs.forEach(f => f(now)); }, 1000 / 30);
  } });
  await ready(page); await cityBuilt(page); await fakeDraw(page, 0);
  await page.evaluate(() => { UT.E.tier = 'mid'; UT.E.frameT.length = 0; UT.E.ctl.autoRotate = true; UT.E.ctl.emit('change'); });
  await page.waitForTimeout(3000);
  await page.evaluate(() => { UT.E.ctl.autoRotate = false; });
  await page.waitForTimeout(1200);
  eq(await page.evaluate(() => UT.E.tier), 'mid', 'the quality tier');
});
test('zoom: slow drawing lowers the quality only after the fingers have left', async open => {
  const { page } = await open({ mobile: true });
  await ready(page); await cityBuilt(page); await fakeDraw(page, 45);
  await page.evaluate(() => { UT.E.tier = 'mid'; UT.E.frameT.length = 0; });
  const h = await hand(page);
  await h.down({ 1: [170, 350] });
  for (let i = 0; i < 40; i++) { await page.waitForTimeout(50); await h.move({ 1: [170 + 40 * Math.sin(i / 4), 350] }); }
  eq(await page.evaluate(() => UT.E.tier), 'mid', 'the tier while the finger is down');
  await h.up();
  await page.waitForFunction(() => UT.E.tier === 'low', null, { timeout: 5000 });
});
test('zoom: no shader is compiled while the fingers zoom in', async open => {
  const { page } = await open({ mobile: true, init: () => {
    window.__links = 0;
    const P = WebGL2RenderingContext.prototype, o = P.linkProgram;
    P.linkProgram = function (p) { window.__links++; return o.call(this, p); };
  } });
  await ready(page); await cityBuilt(page);
  await page.waitForTimeout(1500);
  const h = await hand(page), links = () => page.evaluate(() => window.__links), seen = [];
  await page.evaluate(() => { UT.E.base = 1000; });   // this computer draws slowly: keep the quality as it is
  for (let k = 0; k < 3; k++) {
    const a = await links();
    await h.thumbPinch(10);
    await h.up({ 1: [170, 380] }); await page.waitForTimeout(30); await h.up();
    await page.waitForTimeout(1500);   // the shadows are redrawn at rest: their shaders count too
    seen.push(await links() - a);
  }
  const near = await page.evaluate(() => UT.E.lodStat.near);
  assert(near > 0, 'the zoom got to the detailed buildings: ' + near);
  eq(seen, [0, 0, 0], 'shader programs built during each pinch and the rest after it');
});
test('zoom: when the browser resets the 3D the map comes back by itself, as it was', async open => {
  const { page } = await open({ mobile: true });
  await ready(page); await cityBuilt(page);
  await page.evaluate(() => { const c = UT.CITY.ds.find(d => d.label === 'Центр').cen; setCam({ x: c[0], z: c[1], d: 2500, p: 0.7, a: 0 }); UT.E.tier = 'low'; UT.E.dpr = 1; UT.E.ctl.emit('change'); });
  await page.waitForTimeout(1500);
  const clip = { x: 0, y: 80, width: 330, height: 300 }, grab = async () => (await page.screenshot({ clip })).toString('base64'), before = await grab();
  await page.evaluate(() => { window.__gl = UT.E.R.getContext().getExtension('WEBGL_lose_context'); window.__gl.loseContext(); });
  await page.waitForTimeout(400);
  await page.evaluate(() => window.__gl.restoreContext());
  await page.waitForTimeout(2000);
  const diff = await page.evaluate(async ([a, b]) => {
    const px = async s => { const im = await createImageBitmap(await (await fetch('data:image/png;base64,' + s)).blob()), c = new OffscreenCanvas(im.width, im.height), g = c.getContext('2d'); g.drawImage(im, 0, 0); return g.getImageData(0, 0, im.width, im.height).data; };
    const x = await px(a), y = await px(b); let s = 0; for (let i = 0; i < x.length; i++) if (i % 4 < 3) s += Math.abs(x[i] - y[i]); return s / (x.length * 0.75);
  }, [before, await grab()]);
  assert(diff < 6, `the picture is the same as before (mean difference ${diff.toFixed(1)} of 255)`);
  eq(await page.evaluate(() => [...document.querySelectorAll('#toast.on, .toast.on')].map(e => e.innerText)), [], 'no alarm left on the screen');
});
test('zoom: close up, shadows start at the walls', async open => {
  const { page } = await open();
  await ready(page); await cityBuilt(page);
  const r = await page.evaluate(async () => {
    const out = {};
    for (const d of [300, 3000]) {
      const s = UT.camState(); setCam({ ...s, d, p: 0.8 }); UT.E.ctl.emit('change');
      await new Promise(f => setTimeout(f, 1200));
      const h = UT.E.sun.shadow, c = h.camera; out[d] = +(-h.bias * (c.far - c.near)).toFixed(2);
    }
    return out;
  });
  // how far from a wall (metres along the light) its shadow begins; it was 13 m everywhere, so low houses had none
  assert(r[300] >= 0 && r[300] <= 0.4 && r[3000] <= 1.5, 'the gap between a wall and its shadow, metres: ' + JSON.stringify(r));
});
test('sheet: a finger on the header lifts the sheet without a jump, and the layer dock rides with it', async open => {
  const { page } = await open({ mobile: true });
  await ready(page);
  await page.waitForTimeout(500);
  // touch input reaches the page with the next frame: wait one before reading positions
  const s0 = await sheetBox(page), f = await finger(page, 200, s0.top + 30);
  await f.to(200, s0.top + 20, 2);
  await page.waitForTimeout(60);
  const s1 = await sheetBox(page);
  await f.to(200, s0.top - 170, 10);
  await page.waitForTimeout(60);
  const s2 = await sheetBox(page);
  assert(Math.abs(s1.top - s0.top) <= 4, `no jump at the start: ${s0.top} → ${s1.top}`);
  assert(Math.abs(s0.top - 200 - s2.top) <= 8, `the sheet follows the finger: ${s0.top} → ${s2.top}`);
  assert(Math.abs(s2.lens - (s2.top - 10)) <= 3, `the dock rides 10 px above the sheet mid-drag: ${JSON.stringify(s2)}`);
  await f.up();
  await page.waitForTimeout(600);
  const s3 = await sheetBox(page);
  eq(s3.sheet, 'half', 'settles on the nearest state');
  assert(Math.abs(s3.lens - (s3.top - 10)) <= 3, `dock above the settled sheet: ${JSON.stringify(s3)}`);
});
test('sheet: a quick flick moves the sheet one step in its direction', async open => {
  const { page } = await open({ mobile: true });
  await ready(page);
  await page.waitForTimeout(500);
  let s = await sheetBox(page), f = await finger(page, 200, s.top + 30);
  await f.to(200, s.top - 30, 4, 12);
  await f.up();
  await page.waitForTimeout(600);
  eq((await sheetBox(page)).sheet, 'half', 'a 60 px flick up from peek opens half');
  s = await sheetBox(page); f = await finger(page, 200, s.top + 20);
  await f.to(200, s.top - 40, 4, 12);
  await f.up();
  await page.waitForTimeout(600);
  eq((await sheetBox(page)).sheet, 'full', 'a flick up from half opens full');
  s = await sheetBox(page); f = await finger(page, 200, s.top + 20);
  await f.to(200, s.top + 80, 4, 12);
  await f.up();
  await page.waitForTimeout(600);
  eq((await sheetBox(page)).sheet, 'half', 'a flick down from full goes to half');
});
test('sheet: a full sheet scrolls its content, and pulled down from the top it comes down', async open => {
  const { page } = await open({ mobile: true });
  await ready(page);
  await page.evaluate(() => UT.setSheet('full'));
  await page.waitForTimeout(600);
  const b = await page.evaluate(() => { const r = document.querySelector('#pbody').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height * 0.7 }; });
  let f = await finger(page, b.x, b.y);
  await f.to(b.x, b.y - 300, 10);
  await f.up();
  await page.waitForTimeout(700);
  const sc = await page.evaluate(() => ({ st: document.querySelector('#pbody').scrollTop, sheet: UT.S.sheet }));
  assert(sc.st > 50 && sc.sheet === 'full', 'the content scrolled, the sheet stayed full: ' + JSON.stringify(sc));
  await page.evaluate(() => { document.querySelector('#pbody').scrollTop = 0; });
  await page.waitForTimeout(200);
  const t0 = (await sheetBox(page)).top;
  f = await finger(page, b.x, b.y - 200);
  await f.to(b.x, b.y + 60, 12, 20);
  await page.waitForTimeout(60);
  const mid = (await sheetBox(page)).top;
  await f.up();
  await page.waitForTimeout(700);
  assert(mid > t0 + 150, `the sheet comes down with the finger: ${t0} → ${mid}`);
  assert((await sheetBox(page)).sheet !== 'full', 'and settles lower');
});
test('live: the weather now says it is not what the map shows, and the map says its period', async open => {
  const { page } = await open({ claude: null, meteo: true });
  await ready(page);
  await page.waitForSelector('#pbody .live');
  await page.evaluate(() => UT.setLens('lst'));
  await page.waitForTimeout(300);
  const t = await page.evaluate(() => ({ live: document.querySelector('#pbody .live').innerText, lg: [...document.querySelectorAll('.lg')].map(e => e.textContent).join(' | ') }));
  assert(/Погода сейчас/.test(t.live), 'titled as the weather now: ' + t.live);
  assert(/лета 2025/.test(t.live) && /не погоду|другое/.test(t.live), 'explains the heat map is summer 2025, not the weather: ' + t.live);
  assert(/лето 2025/.test(t.lg), 'the heat legend names its period: ' + t.lg);
  await page.evaluate(() => UT.setLens('pm'));
  await page.waitForTimeout(300);
  const p = await page.evaluate(() => ({ live: document.querySelector('#pbody .live').innerText, lg: [...document.querySelectorAll('.lg')].map(e => e.textContent).join(' | ') }));
  assert(/за год/.test(p.live) && /в среднем/.test(p.live), 'air: the map is a yearly estimate, with its average: ' + p.live);
  assert(/за год/.test(p.lg), 'the air legend says yearly: ' + p.lg);
});

// ---------- Round 5: the app — today's brief, install, offline, every morning ----------
test('brief: today’s weather and air with advice in the city card, in the chosen language', async open => {
  const { page } = await open({ claude: null, meteo: true });
  await ready(page);
  await page.waitForSelector('#pbody .live .day');
  const t = await page.$eval('#pbody .live .day', e => e.innerText);
  assert(/Сегодня/.test(t) && /−12…−5°, снег/.test(t) && /в маске/.test(t), t);
  await page.click('#bLang'); await page.click('#langMenu [data-act="lang:kk"]'); await page.waitForTimeout(300);
  const k = await page.$eval('#pbody .live .day', e => e.innerText);
  assert(/Бүгін/.test(k) && /қар/.test(k) && /маска/.test(k), k);
});
test('app: installable — manifest, icons, and a service worker that opens it offline', async open => {
  const { page } = await open({ claude: null, sw: true });
  await ready(page);
  const m = await page.evaluate(async () => (await fetch(document.querySelector('link[rel="manifest"]').href)).json());
  eq([m.short_name, m.display, m.start_url, m.scope], ['UrbanTwin', 'standalone', './', './'], 'manifest');
  const icons = await page.evaluate(async m => Promise.all(m.icons.map(async i => [i.sizes, i.purpose || 'any', (await fetch(i.src)).status])), m);
  assert(icons.length >= 3 && icons.every(i => i[2] === 200) && icons.some(i => i[1] === 'maskable'), 'icons: ' + JSON.stringify(icons));
  eq(await page.evaluate(async () => (await fetch(document.querySelector('link[rel="apple-touch-icon"]').href)).status), 200, 'apple touch icon');
  const sw = await page.evaluate(async () => (await navigator.serviceWorker.ready).active.scriptURL);
  assert(/\/sw\.js$/.test(sw), 'service worker active: ' + sw);
  await page.waitForTimeout(1500);
  await page.context().setOffline(true);
  await page.reload();
  await page.waitForFunction(() => window.UT && window.UT.ready(), null, { timeout: 60000 });
  eq(await page.evaluate(() => [document.title, UT.CITY.ds.length]), ['UrbanTwin', 7], 'opens offline, city and all');
});
test('app: every morning — a calendar for any phone, notifications where the browser can', async open => {
  // the full Chromium: the light headless build refuses notifications whatever the permission
  const { page, ctx } = await open({ claude: null, meteo: true, sw: true, full: true });
  await ready(page);
  await ctx.grantPermissions(['notifications'], { origin: new URL(page.url()).origin });
  await page.click('#pbody .live [data-act="morning"]');
  const d = await page.$eval('#dlg', e => ({ text: e.innerText, cal: (e.querySelector('a[href^="webcal:"]') || {}).href || '' }));
  assert(/\/feeds\/oskemen-ru\.ics$/.test(d.cal), 'a calendar subscription for this city and language: ' + d.cal);
  await page.click('#dlg [data-act="notifyon"]');
  let n = [];
  for (let i = 0; i < 60 && !n.length; i++) { await page.waitForTimeout(250); n = await page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map(x => [x.title, x.body])); }
  assert(/Усть-Каменогорск · сегодня/.test(n[0][0]) && /снег/.test(n[0][1]), 'the morning brief as a notification: ' + JSON.stringify(n));
  eq(await page.evaluate(() => JSON.parse(localStorage.getItem('urbantwin2.prefs')).morning), true, 'remembered');
  await page.keyboard.press('Escape');
  assert(await page.$eval('#dlg', e => e.hidden), 'the dialog closes with Escape');
});
test('app: the city menu offers to install the app when the browser can', async open => {
  const { page } = await open({ claude: null });
  await ready(page);
  await page.evaluate(() => { const e = new Event('beforeinstallprompt'); e.prompt = () => { window.__prompted = true; return Promise.resolve(); }; e.userChoice = Promise.resolve({ outcome: 'accepted' }); window.dispatchEvent(e); });
  await page.click('#cityBtn');
  await page.click('#cityMenu [data-act="install"]');
  eq(await page.evaluate(() => window.__prompted), true, 'the browser’s install prompt opened');
});
test('app: on an iPhone the install item explains Share → Add to Home Screen', async open => {
  const { page } = await open({ mobile: true, claude: null, lang: 'kk' });
  await ready(page);
  await page.click('#cityBtn');
  await page.click('#cityMenu [data-act="install"]');
  const t = await page.$eval('#dlg', e => e.innerText);
  assert(/Бөлісу/.test(t) && /Басты экранға/.test(t), t);
});
// ---------- Round 6: the install item in every browser ----------
const UA = {
  chrome: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  telegram: 'Mozilla/5.0 (Linux; Android 14; SM-A546E Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 Telegram-Android/11.4.2 (Samsung SM-A546E; Android 14; SDK 34; AVERAGE)',
  samsung: 'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/27.0 Chrome/125.0.0.0 Mobile Safari/537.36',
  firefoxPC: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0'
};
const phone = ua => ({ claude: null, viewport: { width: 412, height: 860 }, touch: true, ua });
async function installText(open, o) {
  const env = await open(o), { page } = env;
  await ready(page);
  await page.click('#cityBtn');
  assert(await page.$('#cityMenu [data-act="install"]'), 'the city menu has the install item');
  await page.click('#cityMenu [data-act="install"]');
  await page.waitForTimeout(250);
  const r = await page.$eval('#dlg', e => ({ open: !e.hidden, text: e.innerText, links: [...e.querySelectorAll('a')].map(a => a.getAttribute('href')) }));
  assert(r.open, 'the steps are shown');
  await env.ctx.close();
  return r;
}
test('install: Chrome on Android that offers no prompt still gets the item, with the steps in its menu', async open => {
  const r = await installText(open, phone(UA.chrome));
  assert(/⋮/.test(r.text) && /Установить приложение/.test(r.text) && /Добавить на главный экран/.test(r.text), r.text);
  assert(/уже установлено/.test(r.text) && /инкогнито/.test(r.text), 'and says why the item may be missing there: ' + r.text);
});
test('install: opened inside a chat app it leads to Chrome', async open => {
  const r = await installText(open, phone(UA.telegram));
  assert(r.links.some(h => /^intent:\/\/[^#]+#Intent;scheme=http[s]?;package=com\.android\.chrome;.*end$/.test(h)), 'a button that opens this page in Chrome: ' + JSON.stringify(r.links));
  assert(/Chrome/.test(r.text), r.text);
});
test('install: Samsung Internet and a computer browser get their own steps', async open => {
  const s = await installText(open, phone(UA.samsung));
  assert(/☰/.test(s.text) && /Главный экран/i.test(s.text), s.text);
  const f = await installText(open, { claude: null, ua: UA.firefoxPC });
  assert(/Chrome/.test(f.text) && /Edge/.test(f.text), f.text);
});
test('install: the installed app does not offer to install itself', async open => {
  const { page } = await open({ ...phone(UA.chrome), init: () => { const m = window.matchMedia.bind(window); window.matchMedia = q => (/display-mode:\s*standalone/.test(q) ? { matches: true, addEventListener() {}, addListener() {} } : m(q)); } });
  await ready(page);
  await page.click('#cityBtn');
  eq(await page.$$eval('#cityMenu [data-act="install"]', e => e.length), 0, 'install items');
});
test('install: the city card offers it next to the morning brief', async open => {
  const { page } = await open({ ...phone(UA.chrome), meteo: true });
  await ready(page);
  await page.waitForSelector('#pbody .day [data-act="install"]', { state: 'attached', timeout: 8000 });
});
// the browser says the app can be installed (Chrome does, after a while of use)
const canPrompt = page => page.evaluate(() => { const e = new Event('beforeinstallprompt'); e.prompt = () => { window.__prompted = (window.__prompted || 0) + 1; return Promise.resolve(); }; e.userChoice = Promise.resolve({ outcome: 'accepted' }); window.dispatchEvent(e); });
const offerShown = page => page.$eval('#offer', e => !e.hidden && e.getBoundingClientRect().height > 40);
test('install: the steps on screen turn into one button when the browser is ready', async open => {
  const { page } = await open(phone(UA.chrome));
  await ready(page);
  await page.click('#cityBtn'); await page.click('#cityMenu [data-act="install"]');
  await canPrompt(page);
  await page.click('#dlg .btn.pri[data-act="install"]', { timeout: 3000 });
  eq(await page.evaluate(() => window.__prompted), 1, 'the browser’s own install window opened');
  assert(await page.$eval('#dlg', e => e.hidden), 'and the steps are gone');
});
test('install: a phone offers it once; closing the offer is remembered', async open => {
  const { page } = await open({ ...phone(UA.chrome), offer: true });
  await ready(page);
  assert(!(await offerShown(page)), 'not at once');
  await canPrompt(page);
  await page.waitForFunction(() => { const e = document.querySelector('#offer'); return e && !e.hidden; }, null, { timeout: 6000 });
  assert(/UrbanTwin/.test(await page.$eval('#offer', e => e.innerText)), 'names the app');
  await page.click('#offer [data-act="offerno"]');
  assert(!(await offerShown(page)), 'closed');
  eq(await page.evaluate(() => JSON.parse(localStorage.getItem('urbantwin2.prefs')).offered), true, 'remembered');
  await canPrompt(page); await page.waitForTimeout(1500);
  assert(!(await offerShown(page)), 'does not come back');
});
test('install: an iPhone, which never announces it, gets the offer after a while of use', async open => {
  const { page } = await open({ mobile: true, claude: null, offer: true });
  await ready(page);
  await page.evaluate(() => UT.appCfg({ offer: 1500 }));
  await page.waitForFunction(() => { const e = document.querySelector('#offer'); return e && !e.hidden; }, null, { timeout: 8000 });
  await page.click('#offer [data-act="install"]');
  assert(/Поделиться/.test(await page.$eval('#dlg', e => e.innerText)), 'the steps for an iPhone');
  assert(!(await offerShown(page)), 'the offer is gone');
});
test('install: the offer waits while something else is open, and a computer never gets it', async open => {
  const { page, ctx } = await open({ ...phone(UA.chrome), offer: true });
  await ready(page);
  await page.evaluate(() => UT.toggleChat(true));
  await canPrompt(page); await page.waitForTimeout(1500);
  assert(!(await offerShown(page)), 'not over the chat');
  await ctx.close();
  const pc = await open({ claude: null, offer: true });
  await ready(pc.page);
  await canPrompt(pc.page); await pc.page.waitForTimeout(1500);
  assert(!(await offerShown(pc.page)), 'not on a computer');
});
test('install: an offer the browser makes before the app has started is not lost', async open => {
  const { page } = await open({ ...phone(UA.chrome), init: () => {
    new MutationObserver((m, o) => {
      if (!document.getElementById('intro')) return;
      o.disconnect();
      const e = new Event('beforeinstallprompt', { cancelable: true });
      e.prompt = () => { window.__prompted = 1; return Promise.resolve(); };
      window.dispatchEvent(e); window.__early = !window.UT;
    }).observe(document, { childList: true, subtree: true });
  } });
  await ready(page);
  eq(await page.evaluate(() => window.__early), true, 'the offer came first');
  await page.click('#cityBtn'); await page.click('#cityMenu [data-act="install"]');
  eq(await page.evaluate(() => window.__prompted), 1, 'the browser’s install window opened');
});
