// usage: node test/ui/snap.cjs <out.png> <desktop|mobile|WxH> "<js run after ready>" [waitMs] [optsJSON]
const { launch, B, open, ready } = require('./lib.cjs');
(async () => {
  const [out, mode, js, wait, oj] = process.argv.slice(2);
  await launch();
  const o = Object.assign({}, oj ? JSON.parse(oj) : {});
  if (mode === 'mobile') o.mobile = true; else if (/^\d+x\d+$/.test(mode || '')) { const [w, h] = mode.split('x').map(Number); o.viewport = { width: w, height: h }; }
  const env = await open(o);
  if (!o.noReady) await ready(env.page);
  if (js) await env.page.evaluate(js);
  await env.page.waitForTimeout(+(wait || 1200));
  await env.page.screenshot({ path: out });
  if (env.errors.length) console.log('page errors:', env.errors.join(' | '));
  await B.browser.close();
})().catch(e => { console.error(e); process.exit(1); });
