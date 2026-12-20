// UrbanTwin browser tests. usage: node test/ui/e2e.cjs [name-prefix ...]  (server: see lib.cjs)
const { tests, launch, B, open, sleep } = require('./lib.cjs');
require('./suites.cjs');

(async () => {
  const filt = process.argv.slice(2);
  const run = tests.filter(t => !filt.length || filt.some(f => t.name.startsWith(f)));
  await launch();
  let pass = 0, fail = 0;
  for (const t of run) {
    const t0 = Date.now();
    let env = null;
    const track = async o => { env = await open(o); return env; };
    try {
      await Promise.race([t.fn(track), sleep(150000).then(() => { throw new Error('timeout 150 s'); })]);
      pass++; console.log(`PASS ${t.name} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
    } catch (e) {
      fail++; console.log(`FAIL ${t.name}: ${e && e.message ? e.message : e}`);
      if (env && env.errors.length) console.log('     page errors: ' + env.errors.slice(0, 3).join(' | '));
    } finally { if (env) await env.ctx.close().catch(() => {}); }
  }
  await B.browser.close();
  if (B.full) await B.full.close();
  console.log(`\n${pass} passed, ${fail} failed, ${run.length} total`);
  process.exit(fail ? 1 : 0);
})();
