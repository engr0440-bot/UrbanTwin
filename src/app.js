// ============ app: install on the home screen, work offline, and the morning brief (calendar, notifications) ============
// The site is the app: a manifest and a service worker (sw.js) make it installable and open it offline. Every morning
// the day's weather and air reach the person two ways that need no server of our own: a calendar subscription,
// rebuilt each morning on GitHub (feeds/<city>-<lang>.ics, an 08:00 event with an alert: works on iPhone too), and,
// where the browser wakes installed apps (Chrome on Android and computers), a notification from the app itself.
const APP = { prompt: null, reg: null, back: null };
const isIOS = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = () => { try { return matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; } catch (e) { return false; } };
const siteURL = () => location.href.split('#')[0].split('?')[0].replace(/index\.html$/, '');
// today in Kazakhstan (one time zone, UTC+5): the brief is for this day
const kzToday = () => new Date(Date.now() + 5 * 36e5).toISOString().slice(0, 10);
const todayOf = days => (days && days.length ? days.find(d => d.date === kzToday()) || days[0] : null);

function initApp() {
  window.addEventListener('beforeinstallprompt', e => { if (e.preventDefault) e.preventDefault(); APP.prompt = e; });
  window.addEventListener('appinstalled', () => { APP.prompt = null; });
  const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  if (!('serviceWorker' in navigator) || inClaude() || !(location.protocol === 'https:' || local)) return;
  navigator.serviceWorker.register('sw.js').then(r => { APP.reg = r; return navigator.serviceWorker.ready; }).then(r => { APP.reg = r; appPrefs({ today: !!S.morning }); }).catch(() => { /* blocked or unsupported: the site still works */ });
}
// install: the browser's own prompt where it offers one; on an iPhone, the two taps in Safari
const canInstall = () => !standalone() && !inClaude() && (!!APP.prompt || isIOS());
async function installApp() {
  if (APP.prompt) { const p = APP.prompt; APP.prompt = null; try { await p.prompt(); } catch (e) { /* dismissed */ } return; }
  dialog(L('Установить на iPhone', 'Install on iPhone', 'iPhone-ға орнату'), `<ol class="steps">
    <li>${L('Откройте сайт в Safari и нажмите «Поделиться»', 'Open the site in Safari and tap Share', 'Сайтты Safari-де ашып, «Бөлісу» түймесін басыңыз')} ${ico('share')}</li>
    <li>${L('Выберите «На экран „Домой“»', 'Choose Add to Home Screen', '«Басты экранға қосу» тармағын таңдаңыз')}</li>
    <li>${L('Нажмите «Добавить»: UrbanTwin откроется как приложение, на весь экран', 'Tap Add: UrbanTwin opens like an app, full screen', '«Қосу» түймесін басыңыз: UrbanTwin қосымша сияқты толық экранда ашылады')}</li></ol>`);
}
// the service worker learns the city, language and whether the morning brief is on; it keeps its own "shown today"
function appPrefs(extra) {
  const sw = (navigator.serviceWorker && navigator.serviceWorker.controller) || (APP.reg && APP.reg.active);
  if (!sw) return;
  const c = cityById(S.city), lv = typeof liveOf === 'function' ? liveOf(c.id) : null;
  sw.postMessage({ prefs: { city: c.id, name: cn(c), lang: S.lang, lat: c.lat, lon: c.lon, url: siteURL() + '#' + c.id, morning: !!S.morning }, days: lv && lv.days, ...extra });
}
const notesWork = () => 'Notification' in window && !!APP.reg && !isIOS();
function morningDialog() {
  const c = cityById(S.city), feed = `${siteURL()}feeds/${c.id}-${S.lang}.ics`;
  dialog(L('Сводка каждое утро', 'A brief every morning', 'Күн сайын таңғы шолу'), `
    <p>${L(`Погода и воздух на день в городе ${esc(cn(c))}: одна строка и совет — маска, мороз, жара, ветер. Каждое утро в 8:00.`, `The day’s weather and air in ${esc(cn(c))}: one line and a tip — mask, frost, heat, wind. Every morning at 8:00.`, `${esc(cn(c))} қаласындағы күннің ауа райы мен ауасы: бір жол және кеңес — маска, аяз, аптап, жел. Күн сайын таңғы 8:00-де.`)}</p>
    <a class="btn pri" href="${esc(feed.replace(/^https?:/, 'webcal:'))}">${ico('cal')}${L('Добавить в Календарь', 'Add to Calendar', 'Күнтізбеге қосу')}</a>
    <p class="mu">${L('На iPhone откроется «Календарь»: подпишитесь, и сводка будет приходить напоминанием. Для Google Календаря скопируйте ссылку и добавьте календарь по URL.', 'On iPhone, Calendar opens: subscribe and the brief arrives as an alert. For Google Calendar, copy the link and add a calendar from URL.', 'iPhone-да «Күнтізбе» ашылады: жазылыңыз, сонда шолу еске салғыш болып келеді. Google Күнтізбесі үшін сілтемені көшіріп, күнтізбені URL арқылы қосыңыз.')}</p>
    <button type="button" class="lnk" data-act="copyfeed" data-u="${esc(feed)}">${L('Скопировать ссылку календаря', 'Copy the calendar link', 'Күнтізбе сілтемесін көшіру')}</button>
    ${notesWork() ? `<div class="dsep"></div>
    <button type="button" class="btn" data-act="notifyon">${ico('bell')}${S.morning ? L('Уведомления включены — показать сейчас', 'Notifications are on — show now', 'Хабарландыру қосулы — қазір көрсету') : L('Уведомления приложения', 'App notifications', 'Қосымша хабарландырулары')}</button>
    <p class="mu">${L('Раз в день от самого приложения: в Chrome на Android и компьютере, когда приложение установлено, иначе — при первом открытии за день.', 'Once a day from the app itself: in Chrome on Android and computers when the app is installed, otherwise when you first open it that day.', 'Күніне бір рет қосымшаның өзінен: Android пен компьютердегі Chrome-да қосымша орнатылғанда, әйтпесе күннің алғашқы ашылуында.')}</p>` : ''}`);
}
async function notifyOn() {
  let p = Notification.permission;
  if (p === 'default') { try { p = await Notification.requestPermission(); } catch (e) { p = 'denied'; } }
  if (p !== 'granted') { toast(L('Уведомления запрещены в настройках браузера', 'Notifications are blocked in the browser settings', 'Хабарландырулар браузер баптауларында тыйым салынған')); return; }
  S.morning = true; saveState();
  try { if (APP.reg && APP.reg.periodicSync) await APP.reg.periodicSync.register('ut-morning', { minInterval: 12 * 36e5 }); } catch (e) { /* not offered: the brief comes when the app opens */ }
  appPrefs({ now: true });
  toast(L('Готово: сводка будет приходить каждое утро', 'Done: the brief will come every morning', 'Дайын: шолу күн сайын таңертең келеді'));
}
async function copyFeed(u) {
  try { await navigator.clipboard.writeText(u); toast(L('Ссылка календаря скопирована', 'Calendar link copied', 'Күнтізбе сілтемесі көшірілді')); }
  catch (e) { toast(u, 8000); }
}
// a small dialog over the app: the title, then the body; Escape, the close button or a click outside closes it
function dialog(title, html) {
  const d = $('#dlg');
  d.querySelector('.dbox').innerHTML = `<div class="dh"><h2 id="dlgT">${title}</h2><button type="button" class="ib" data-act="dlgclose" aria-label="${L('Закрыть', 'Close', 'Жабу')}">${ico('close')}</button></div>${html}`;
  APP.back = document.activeElement;
  d.hidden = false;
  const f = d.querySelector('.dbox a, .dbox button:not([data-act="dlgclose"])') || d.querySelector('.dbox button');
  if (f) f.focus();
}
function closeDialog() {
  const d = $('#dlg');
  if (d.hidden) return false;
  d.hidden = true;
  if (APP.back && APP.back.focus) APP.back.focus();
  return true;
}
