/* UrbanTwin service worker 6f75c04087 */
// ============ brief: one day's weather and air in a line, with advice ============
// Shared by the app (today's card), the service worker (the morning notification) and the calendar feed built every
// morning on GitHub (pipeline/daily_feed.mjs). No page, no app state: every function takes the language.
// Numbers are written as Kazakhstan writes them: −5 with a real minus, 3,2 with a decimal comma (English: 3.2).
const BRIEF_WHO = 15; // WHO 24-hour guideline for PM2.5 (2021), µg/m³: the day's air is compared with it
const bT = (lang, ru, en, kk) => (lang === 'en' ? en : lang === 'kk' ? kk : ru);
const bNum = (x, d, lang) => { const s = (Math.round(x * Math.pow(10, d)) / Math.pow(10, d)).toFixed(d); return (lang === 'en' ? s : s.replace('.', ',')).replace(/^-/, '−').replace(/^−0$/, '0'); };
const bOk = v => typeof v === 'number' && isFinite(v);

// the sky, from the WMO weather code Open-Meteo gives
function wmoText(code, lang) {
  const c = +code;
  if (c === 0) return bT(lang, 'ясно', 'clear', 'ашық');
  if (c <= 2) return bT(lang, 'малооблачно', 'partly cloudy', 'аздап бұлтты');
  if (c === 3) return bT(lang, 'пасмурно', 'overcast', 'бұлтты');
  if (c === 45 || c === 48) return bT(lang, 'туман', 'fog', 'тұман');
  if (c >= 51 && c <= 57) return bT(lang, 'морось', 'drizzle', 'сіркіреме');
  if ((c >= 61 && c <= 67) || (c >= 80 && c <= 82)) return bT(lang, 'дождь', 'rain', 'жаңбыр');
  if ((c >= 71 && c <= 77) || c === 85 || c === 86) return bT(lang, 'снег', 'snow', 'қар');
  if (c >= 95) return bT(lang, 'гроза', 'thunderstorm', 'найзағай');
  return '';
}
const isSnow = c => (c >= 71 && c <= 77) || c === 85 || c === 86;

// the days of one place from the two Open-Meteo answers (forecast with daily values, air quality with hourly PM2.5)
function forecastDays(w, a) {
  const D = (w && w.daily) || {}, H = (a && a.hourly) || {}, pm = {};
  (H.time || []).forEach((t, i) => { const v = H.pm2_5 && H.pm2_5[i], k = String(t).slice(0, 10); if (bOk(v) && !(pm[k] >= v)) pm[k] = v; });
  return (D.time || []).map((date, i) => {
    const g = k => (D[k] && bOk(D[k][i]) ? D[k][i] : null);
    return { date, tmin: g('temperature_2m_min'), tmax: g('temperature_2m_max'), pr: g('precipitation_sum'), wind: g('wind_speed_10m_max'), uv: g('uv_index_max'), code: g('weather_code'), pm: bOk(pm[date]) ? pm[date] : null };
  });
}
// both requests for a list of places, today and the week ahead in each place's own time
function forecastURLs(lats, lons) {
  const q = `latitude=${lats.join(',')}&longitude=${lons.join(',')}`;
  return [
    `https://api.open-meteo.com/v1/forecast?${q}&current=temperature_2m,wind_speed_10m,wind_direction_10m&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,wind_speed_10m_max,uv_index_max,weather_code&wind_speed_unit=ms&timezone=auto&forecast_days=7`,
    `https://air-quality-api.open-meteo.com/v1/air-quality?${q}&current=pm2_5,us_aqi&hourly=pm2_5&timezone=auto&forecast_days=5`
  ];
}

// d: { tmin, tmax, code, pr (mm), wind (m/s), uv, pm (the day's highest hourly PM2.5) }; any value may be missing
// → { line, advice: up to two, the most serious first, level: 'bad' | 'warn' | 'ok' }
function dayBrief(d, lang) {
  const parts = [];
  if (bOk(d.tmin) && bOk(d.tmax)) parts.push(`${bNum(d.tmin, 0, lang)}…${bNum(d.tmax, 0, lang)}°`);
  const sky = bOk(d.code) ? wmoText(d.code, lang) : '';
  if (sky) parts.push(sky);
  if (bOk(d.wind) && d.wind >= 6) parts.push(bT(lang, `ветер до ${bNum(d.wind, 0, lang)} м/с`, `wind up to ${bNum(d.wind, 0, lang)} m/s`, `жел ең көбі ${bNum(d.wind, 0, lang)} м/с`));
  if (bOk(d.pm)) {
    const v = bNum(d.pm, 0, lang), r = bNum(d.pm / BRIEF_WHO, 1, lang);
    parts.push(d.pm > BRIEF_WHO
      ? bT(lang, `PM2.5 до ${v} — в ${r} раза выше суточной нормы ВОЗ`, `PM2.5 up to ${v} — ${r}× the WHO daily guideline`, `PM2.5 ең көбі ${v} — ДДСҰ тәуліктік нормасынан ${r} есе жоғары`)
      : bT(lang, `PM2.5 до ${v}`, `PM2.5 up to ${v}`, `PM2.5 ең көбі ${v}`));
  }
  // [severity, text]: 2 serious, 1 worth knowing, 0 good news
  const A = [];
  if (bOk(d.pm)) {
    if (d.pm > 55) A.push([2, bT(lang, 'Воздух очень грязный: на улице маска FFP2, окна открывайте ненадолго днём.', 'Very polluted air: wear an FFP2 mask outside and air rooms briefly around midday.', 'Ауа өте лас: көшеде FFP2 маскасын киіңіз, терезені күндіз аз уақытқа ашыңыз.')]);
    else if (d.pm > 35) A.push([2, bT(lang, 'Воздух грязный: на улице лучше в маске, особенно утром и вечером.', 'Polluted air: a mask outside helps, especially in the morning and evening.', 'Ауа лас: көшеде маска киген дұрыс, әсіресе таңертең және кешке.')]);
    else if (d.pm > BRIEF_WHO) A.push([1, bT(lang, 'Воздух выше нормы ВОЗ: гуляйте днём и подальше от больших дорог.', 'Air above the WHO guideline: walk around midday and away from busy roads.', 'Ауа ДДСҰ нормасынан жоғары: күндіз және үлкен жолдардан алыс серуендеңіз.')]);
    else A.push([0, bT(lang, 'Воздух чистый — хороший день, чтобы пройтись.', 'Clean air: a good day for a walk.', 'Ауа таза — серуендеуге жақсы күн.')]);
  }
  if (bOk(d.tmin) && d.tmin <= -25) A.push([2, bT(lang, 'Сильный мороз: закройте лицо и руки, не задерживайтесь на улице.', 'Severe frost: cover your face and hands, keep outdoor time short.', 'Қатты аяз: бет пен қолды жабыңыз, көшеде ұзақ жүрмеңіз.')]);
  else if (bOk(d.tmin) && d.tmin <= -15) A.push([1, bT(lang, 'Мороз: одевайтесь в несколько слоёв.', 'Frost: dress in layers.', 'Аяз: бірнеше қабат киініңіз.')]);
  if (bOk(d.tmax) && d.tmax >= 35) A.push([2, bT(lang, 'Сильная жара: пейте воду, с 12 до 17 часов лучше в помещении.', 'Extreme heat: drink water and stay indoors from noon to 5 pm.', 'Қатты аптап: су ішіңіз, сағат 12-ден 17-ге дейін үйде болған дұрыс.')]);
  else if (bOk(d.tmax) && d.tmax >= 30) A.push([1, bT(lang, 'Жарко: держитесь тени и пейте воду.', 'Hot: keep to the shade and drink water.', 'Ыстық: көлеңкеде жүріп, су ішіңіз.')]);
  if (bOk(d.wind) && d.wind >= 15) A.push([2, bT(lang, 'Сильный ветер: осторожно у деревьев и рекламных щитов.', 'Strong wind: take care near trees and billboards.', 'Қатты жел: ағаштар мен жарнама тақталарының маңында абай болыңыз.')]);
  if (bOk(d.pr) && bOk(d.code) && isSnow(d.code) && d.pr >= 5) A.push([1, bT(lang, 'Снегопад: заложите больше времени на дорогу.', 'Snowfall: allow extra time for travel.', 'Қар жауады: жолға көбірек уақыт қалдырыңыз.')]);
  else if (bOk(d.pr) && d.pr >= 3 && !(bOk(d.code) && isSnow(d.code))) A.push([1, bT(lang, 'Дождь: возьмите зонт.', 'Rain: take an umbrella.', 'Жаңбыр: қолшатыр алыңыз.')]);
  if (bOk(d.uv) && d.uv >= 6) A.push([1, bT(lang, 'Сильное солнце: крем и головной убор.', 'Strong sun: sunscreen and a hat.', 'Күн белсенді: крем жағып, бас киім киіңіз.')]);
  const top = A.map((a, i) => [a[0], i, a[1]]).sort((x, y) => y[0] - x[0] || x[1] - y[1]);
  const lv = top.length ? top[0][0] : 0;
  return { line: parts.join(', '), advice: top.slice(0, 2).map(a => a[2]), level: lv === 2 ? 'bad' : lv === 1 ? 'warn' : 'ok' };
}
// the morning notification for one city
function briefNote(city, d, lang) {
  const b = dayBrief(d, lang);
  return { title: `${city} · ${bT(lang, 'сегодня', 'today', 'бүгін')}`, body: b.advice.length ? `${b.line}. ${b.advice[0]}` : b.line, level: b.level };
}

// ---------------- calendar feed: a 08:00 event with an alert for each day ahead ----------------
// Kazakhstan keeps one time zone, UTC+5, since 1 March 2024: 08:00 there is 03:00 UTC.
const icsEsc = s => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
// a content line folded at 75 bytes (RFC 5545), never inside a UTF-8 character
function icsFold(line) {
  const enc = new TextEncoder(), out = [];
  let cur = '', n = 0, lim = 75;
  for (const ch of line) {
    const b = enc.encode(ch).length;
    if (n + b > lim) { out.push(cur); cur = ' '; n = 1; lim = 75; }
    cur += ch; n += b;
  }
  out.push(cur);
  return out.join('\r\n');
}
const icsStamp = t => t.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
function icsFeed(city, days, lang, url, now = new Date()) {
  const host = String(url).replace(/^https?:\/\//, '').split('/')[0] || 'urbantwin';
  const L = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', `PRODID:-//UrbanTwin//Daily brief//${lang.toUpperCase()}`, 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    `X-WR-CALNAME:${icsEsc(`UrbanTwin · ${city.name}`)}`,
    `X-WR-CALDESC:${icsEsc(bT(lang, 'Погода и воздух на день, каждое утро в 8:00', 'The day’s weather and air, every morning at 8:00', 'Күннің ауа райы мен ауасы, күн сайын таңғы 8:00-де'))}`,
    'X-WR-TIMEZONE:Asia/Almaty', 'REFRESH-INTERVAL;VALUE=DURATION:PT6H', 'X-PUBLISHED-TTL:PT6H'
  ];
  for (const d of days) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date)) continue;
    const b = dayBrief(d, lang), ymd = d.date.replace(/-/g, ''), summary = `${city.name}: ${b.line}`;
    const desc = [b.line + '.', ...b.advice, '', bT(lang, 'Карта районов: ', 'District map: ', 'Аудандар картасы: ') + `${url}#${city.id}`].join('\n');
    L.push('BEGIN:VEVENT', `UID:urbantwin-${city.id}-${lang}-${ymd}@${host}`, `DTSTAMP:${icsStamp(now)}`, `DTSTART:${ymd}T030000Z`, `DTEND:${ymd}T031500Z`,
      `SUMMARY:${icsEsc(summary)}`, `DESCRIPTION:${icsEsc(desc)}`, `URL:${url}#${city.id}`, 'TRANSP:TRANSPARENT',
      'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsEsc(summary)}`, 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT');
  }
  L.push('END:VCALENDAR');
  return L.map(icsFold).join('\r\n') + '\r\n';
}

// ============ service worker: the installed app opens fast and offline; the morning brief arrives as a notification ============
// build.mjs puts brief.js in front of this file (dayBrief, briefNote, forecastDays, forecastURLs) and the build's version
// in place of __VERSION__, and the list of the page's own fonts in place of __FONTS__. The page tells it the city, language and whether the morning brief is on (message 'prefs').
const CACHE = 'ut-6f75c04087', PREFS = 'ut-prefs';
const SHELL = ['./', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/badge-96.png', './fonts/fira-condensed-cyrillic-500.woff2', './fonts/fira-condensed-cyrillic-ext-500.woff2', './fonts/fira-condensed-latin-500.woff2', './fonts/fira-cyrillic-400.woff2', './fonts/fira-cyrillic-600.woff2', './fonts/fira-cyrillic-ext-400.woff2', './fonts/fira-cyrillic-ext-600.woff2', './fonts/fira-extracondensed-cyrillic-600.woff2', './fonts/fira-extracondensed-cyrillic-ext-600.woff2', './fonts/fira-extracondensed-latin-600.woff2', './fonts/fira-latin-400.woff2', './fonts/fira-latin-600.woff2'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  // a new version drops the old cache: its city files may not match the new app
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('ut-') && k !== CACHE && k !== PREFS).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  // the page itself: the network first, so an update shows at once; the saved copy when offline
  if (r.mode === 'navigate') {
    e.respondWith(fetch(r).then(res => { if (res.ok) { const c = res.clone(); caches.open(CACHE).then(k => k.put('./', c)); } return res; }).catch(() => caches.match('./', { ignoreSearch: true })));
    return;
  }
  // the app's own files: the saved copy at once, refreshed in the background
  if (u.origin !== self.location.origin) return;
  e.respondWith(caches.open(CACHE).then(async c => {
    const hit = await c.match(r);
    const net = fetch(r).then(res => { if (res.ok || res.type === 'opaque') c.put(r, res.clone()); return res; }).catch(() => hit || Response.error());
    return hit || net;
  }));
});

// ---------------- the morning brief ----------------
async function prefs() { const r = await (await caches.open(PREFS)).match('prefs'); return r ? r.json() : null; }
async function savePrefs(p) { await (await caches.open(PREFS)).put('prefs', new Response(JSON.stringify(p), { headers: { 'content-type': 'application/json' } })); }
// today in Kazakhstan (one time zone, UTC+5)
const kzDay = () => new Date(Date.now() + 5 * 36e5).toISOString().slice(0, 10);
// days: the forecast the open page already has (saves a request); otherwise it is fetched here
async function morning(force, given) {
  const p = await prefs();
  if (!p || (!p.morning && !force) || !p.lat) return;
  const today = kzDay();
  if (!force && p.last === today) return;
  let days = Array.isArray(given) && given.length ? given : null;
  if (!days) {
    const [wu, au] = forecastURLs([p.lat], [p.lon]);
    const [w, a] = await Promise.all([fetch(wu).then(r => r.json()), fetch(au).then(r => r.json()).catch(() => null)]);
    days = forecastDays(Array.isArray(w) ? w[0] : w, Array.isArray(a) ? a[0] : a);
  }
  const d = days.find(x => x.date === today) || days[0];
  if (!d) return;
  const n = briefNote(p.name, d, p.lang);
  await self.registration.showNotification(n.title, { body: n.body, icon: 'icons/icon-192.png', badge: 'icons/badge-96.png', tag: 'ut-morning', lang: p.lang, data: { url: p.url } });
  p.last = today;
  await savePrefs(p);
}
// a browser that wakes installed apps now and then (Chrome on Android and computers) brings the brief once a day
self.addEventListener('periodicsync', e => { if (e.tag === 'ut-morning') e.waitUntil(morning(false)); });
self.addEventListener('message', e => {
  const m = e.data || {};
  // the page's settings replace ours, but "shown today" stays ours
  if (m.prefs) e.waitUntil(prefs().then(old => savePrefs({ ...m.prefs, last: old && old.last })).then(() => (m.now ? morning(true, m.days) : m.today ? morning(false, m.days) : null)));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || './';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(ws => { const w = ws.find(c => 'focus' in c); return w ? w.focus() : self.clients.openWindow(url); }));
});
