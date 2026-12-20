// Builds feeds/<city>-<lang>.ics for the morning brief: the Open-Meteo forecast for the seven cities becomes one 08:00
// event a day (with an alert) for the week ahead, in Kazakh, Russian and English. Runs every morning on GitHub
// (.github/workflows/daily-feed.yml); a phone's Calendar subscribed to a feed shows the alert. No dependencies.
// FEED_FIXTURE=path.json (an object { w, a } with the two answers) builds the feeds without the network, for checks.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const here = p => new URL(p, import.meta.url).pathname;
const src = f => readFileSync(here('../src/' + f), 'utf8');
// brief.js is the plain script the app and its service worker share: evaluate it and take its functions
const B = new Function(src('brief.js') + '\nreturn { forecastURLs, forecastDays, icsFeed };')();
// the city list, as core.js has it: id, names [ru, en, kk], coordinates
const CITIES = [...src('core.js').matchAll(/\{ id: '(\w+)', n: \['([^']+)', '([^']+)', '([^']+)'\], lat: ([\d.]+), lon: ([\d.]+) \}/g)]
  .map(m => ({ id: m[1], n: { ru: m[2], en: m[3], kk: m[4] }, lat: +m[5], lon: +m[6] }));
if (CITIES.length !== 7) throw new Error(`expected 7 cities in src/core.js, found ${CITIES.length}`);
const SITE = process.env.SITE_URL || 'https://engr0440-bot.github.io/UrbanTwin/';
const get = async u => {
  for (let i = 0; i < 4; i++) {
    try { const r = await fetch(u); if (r.ok) return await r.json(); } catch (e) { /* retry */ }
    await new Promise(r => setTimeout(r, 4000 * (i + 1)));
  }
  throw new Error('no answer from ' + u);
};
let w, a;
if (process.env.FEED_FIXTURE) ({ w, a } = JSON.parse(readFileSync(process.env.FEED_FIXTURE, 'utf8')));
else {
  const [wu, au] = B.forecastURLs(CITIES.map(c => c.lat), CITIES.map(c => c.lon));
  // the weather is needed; without the air forecast the feeds still go out, without PM2.5
  [w, a] = await Promise.all([get(wu), get(au).catch(() => null)]);
}
const W = Array.isArray(w) ? w : [w], A = Array.isArray(a) ? a : [a];
mkdirSync(here('../feeds'), { recursive: true });
let files = 0, days = 0;
CITIES.forEach((c, i) => {
  const d = B.forecastDays(W[i], A[i] || null);
  days = Math.max(days, d.length);
  for (const lang of ['kk', 'ru', 'en']) { writeFileSync(here(`../feeds/${c.id}-${lang}.ics`), B.icsFeed({ id: c.id, name: c.n[lang] }, d, lang, SITE)); files++; }
});
if (!days) throw new Error('the forecast had no days');
console.log(`feeds: ${files} files, ${days} days each`);
