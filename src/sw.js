// ============ service worker: the installed app opens fast and offline; the morning brief arrives as a notification ============
// build.mjs puts brief.js in front of this file (dayBrief, briefNote, forecastDays, forecastURLs) and the build's version
// in place of __VERSION__. The page tells it the city, language and whether the morning brief is on (message 'prefs').
const CACHE = 'ut-__VERSION__', PREFS = 'ut-prefs';
const SHELL = ['./', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/badge-96.png'];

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
  // the app's own files and the font: the saved copy at once, refreshed in the background
  const own = u.origin === self.location.origin, font = /(^|\.)fonts\.(googleapis|gstatic)\.com$/.test(u.hostname);
  if (!own && !font) return;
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
