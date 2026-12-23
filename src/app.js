// ============ app: install on the home screen, work offline, and the morning brief (calendar, notifications) ============
// The site is the app: a manifest and a service worker (sw.js) make it installable and open it offline. Every morning
// the day's weather and air reach the person two ways that need no server of our own: a calendar subscription,
// rebuilt each morning on GitHub (feeds/<city>-<lang>.ics, an 08:00 event with an alert: works on iPhone too), and,
// where the browser wakes installed apps (Chrome on Android and computers), a notification from the app itself.
const APP = { prompt: null, reg: null, back: null, dlg: '', here: false, timer: 0, cfg: { offer: 45000 } };
const isIOS = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = () => { try { return matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; } catch (e) { return false; } };
const siteURL = () => location.href.split('#')[0].split('?')[0].replace(/index\.html$/, '');
// today in Kazakhstan (one time zone, UTC+5): the brief is for this day
const kzToday = () => new Date(Date.now() + 5 * 36e5).toISOString().slice(0, 10);
const todayOf = days => (days && days.length ? days.find(d => d.date === kzToday()) || days[0] : null);

function initApp() {
  // the page's first script (index.html) already caught the browser's offer if it came before this one
  const got = e => { if (e.preventDefault) e.preventDefault(); APP.prompt = e; if (APP.dlg === 'install') installDialog(); };
  if (window.__bip) got(window.__bip);
  window.addEventListener('beforeinstallprompt', got);
  window.addEventListener('appinstalled', () => {
    APP.prompt = null; APP.here = true;
    if (APP.dlg === 'install') closeDialog();
    offerShow(false);
    toast(L('Готово: значок UrbanTwin — среди приложений', 'Done: the UrbanTwin icon is among your apps', 'Дайын: UrbanTwin белгішесі қосымшалардың арасында'));
  });
  if (navigator.getInstalledRelatedApps && !inClaude()) navigator.getInstalledRelatedApps().then(a => { APP.here = a.length > 0; }).catch(() => { /* not told */ });
  clearInterval(APP.timer);
  APP.timer = setInterval(offerTick, 500);
  const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  if (!('serviceWorker' in navigator) || inClaude() || !(location.protocol === 'https:' || local)) return;
  navigator.serviceWorker.register('sw.js').then(r => { APP.reg = r; return navigator.serviceWorker.ready; }).then(r => { APP.reg = r; appPrefs({ today: !!S.morning }); }).catch(() => { /* blocked or unsupported: the site still works */ });
}

// ---------------- install ----------------
// Always offered while the page runs in a browser. Chrome hands over its own install window only after a while of use
// (and never to an app already installed, a private tab or a page inside another app), so without it the steps for the
// browser at hand are shown instead: they always work.
const canInstall = () => !standalone() && !inClaude();
const IN_APP = /; wv\)|Telegram|Instagram|FBA[NV]|FB_IAB|WhatsApp|VKAndroidApp|TikTok|musical_ly|BytedanceWebview|Viber/;
function browserOf(ua = navigator.userAgent) {
  if (isIOS()) return 'ios';
  if (/Android/.test(ua)) return IN_APP.test(ua) ? 'inapp' : /SamsungBrowser/.test(ua) ? 'samsung' : /Firefox|OPR\/|YaBrowser|MiuiBrowser|HuaweiBrowser|UCBrowser|DuckDuckGo/.test(ua) ? 'other' : 'chrome';
  if (/Firefox/.test(ua)) return 'firefox';
  return /Macintosh/.test(ua) && !/Chrom|Edg|OPR|YaBrowser/.test(ua) ? 'safari' : 'desktop';
}
async function installApp() {
  offerDone();
  if (!APP.prompt) { installDialog(); return; }
  const p = APP.prompt;
  APP.prompt = null;
  closeDialog();
  try { await p.prompt(); } catch (e) { /* dismissed */ }
}
function installDialog() {
  const k = browserOf(), li = (...a) => `<ol class="steps">${a.map(x => `<li>${x}</li>`).join('')}</ol>`, mu = t => `<p class="mu">${t}</p>`;
  const app = L('Установить приложение', 'Install app', 'Қосымшаны орнату'), home = L('Добавить на главный экран', 'Add to Home screen', 'Басты экранға қосу');
  const last = L('Нажмите «Установить»: значок UrbanTwin появится среди приложений', 'Tap Install: the UrbanTwin icon appears among your apps', '«Орнату» түймесін басыңыз: UrbanTwin белгішесі қосымшалардың арасында пайда болады');
  // the same page in Chrome, whatever app or browser shows it now
  const chrome = `<a class="btn pri" href="${esc(`intent://${location.host}${location.pathname}#Intent;scheme=${location.protocol.slice(0, -1)};package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(siteURL())};end`)}">${ico('out')}${L('Открыть в Chrome', 'Open in Chrome', 'Chrome-да ашу')}</a>`;
  const copy = `<button type="button" class="lnk" data-act="copysite">${L('Скопировать ссылку', 'Copy the link', 'Сілтемені көшіру')}</button>`;
  const steps = {
    ios: () => li(`${L('Откройте сайт в Safari и нажмите «Поделиться»', 'Open the site in Safari and tap Share', 'Сайтты Safari-де ашып, «Бөлісу» түймесін басыңыз')} ${ico('share')}`,
      L('Выберите «На экран „Домой“»', 'Choose Add to Home Screen', '«Басты экранға қосу» тармағын таңдаңыз'),
      L('Нажмите «Добавить»: UrbanTwin откроется как приложение, на весь экран', 'Tap Add: UrbanTwin opens like an app, full screen', '«Қосу» түймесін басыңыз: UrbanTwin қосымша сияқты толық экранда ашылады')),
    chrome: () => li(L('Нажмите ⋮ справа вверху, в самом Chrome', 'Tap ⋮ at the top right, in Chrome itself', 'Chrome-ның өзіндегі оң жақ жоғарыдағы ⋮ белгісін басыңыз'),
      L(`Выберите «${app}» или «${home}»`, `Choose ${app} or ${home}`, `«${app}» немесе «${home}» тармағын таңдаңыз`), last)
      + mu(L('Нет такого пункта? Значит, приложение уже установлено (поищите значок UrbanTwin), открыта вкладка инкогнито или сайт открыт внутри другого приложения, например Telegram: тогда откройте его в Chrome.', 'No such item? Then the app is already installed (look for the UrbanTwin icon), this is an incognito tab, or the site is open inside another app, such as Telegram: open it in Chrome.', 'Ондай тармақ жоқ па? Демек, қосымша бұрын орнатылған (UrbanTwin белгішесін іздеңіз), инкогнито қойындысы ашық немесе сайт басқа қосымшаның, мысалы Telegram-ның ішінде ашылған: онда оны Chrome-да ашыңыз.')),
    samsung: () => li(L('Нажмите ☰ справа внизу', 'Tap ☰ at the bottom right', 'Оң жақ төмендегі ☰ белгісін басыңыз'),
      L('Выберите «Добавить страницу на», затем «Главный экран»', 'Choose Add page to, then Home screen', '«Бетті қосу», содан кейін «Басты экран» тармағын таңдаңыз'),
      L('Подтвердите: значок UrbanTwin появится на главном экране', 'Confirm: the UrbanTwin icon appears on the home screen', 'Растаңыз: UrbanTwin белгішесі басты экранда пайда болады'))
      + mu(L('Или откройте сайт в Chrome: там это одно нажатие.', 'Or open the site in Chrome, where it takes one tap.', 'Немесе сайтты Chrome-да ашыңыз: онда бір рет басу жеткілікті.')) + chrome,
    inapp: () => `<p>${L(`Сайт открыт внутри другого приложения, отсюда установить нельзя. Откройте его в Chrome и нажмите там «${app}».`, `The site is open inside another app and cannot be installed from here. Open it in Chrome and choose ${app} there.`, `Сайт басқа қосымшаның ішінде ашылған, бұл жерден орнату мүмкін емес. Оны Chrome-да ашып, сонда «${app}» түймесін басыңыз.`)}</p>` + chrome
      + mu(L('Кнопка не сработала? Нажмите ⋮ и выберите «Открыть в браузере» или скопируйте ссылку и вставьте её в Chrome.', 'The button does nothing? Tap ⋮ and choose Open in browser, or copy the link and paste it into Chrome.', 'Түйме жұмыс істемеді ме? ⋮ белгісін басып, «Браузерде ашу» тармағын таңдаңыз немесе сілтемені көшіріп, Chrome-ға қойыңыз.')) + copy,
    other: () => `<p>${L(`Надёжнее всего установить через Chrome: откройте сайт в нём и нажмите «${app}».`, `Chrome is the surest way: open the site there and choose ${app}.`, `Ең сенімдісі — Chrome арқылы орнату: сайтты сонда ашып, «${app}» түймесін басыңыз.`)}</p>` + chrome
      + mu(L(`Или найдите в меню этого браузера «${home}».`, `Or look for ${home} in this browser’s menu.`, `Немесе осы браузердің мәзірінен «${home}» тармағын табыңыз.`)) + copy,
    safari: () => li(L('В строке меню вверху экрана откройте «Файл»', 'Open File in the menu bar at the top of the screen', 'Экранның жоғарғы жағындағы мәзір жолағынан «Файл» тармағын ашыңыз'),
      L('Выберите «Добавить в Dock»', 'Choose Add to Dock', '«Dock-қа қосу» тармағын таңдаңыз'),
      L('Нажмите «Добавить»: UrbanTwin откроется в своём окне', 'Click Add: UrbanTwin opens in its own window', '«Қосу» түймесін басыңыз: UrbanTwin өз терезесінде ашылады'))
      + mu(L('Нужна macOS Sonoma или новее. В Chrome и Edge значок установки есть прямо в адресной строке.', 'Needs macOS Sonoma or newer. In Chrome and Edge the install icon is right in the address bar.', 'macOS Sonoma немесе одан жаңасы керек. Chrome мен Edge-де орнату белгішесі мекенжай жолағының өзінде тұр.')),
    firefox: () => `<p>${L('Firefox на компьютере не устанавливает сайты как приложения. Откройте эту ссылку в Chrome или Edge: значок установки появится в адресной строке.', 'Firefox on a computer does not install sites as apps. Open this link in Chrome or Edge: the install icon appears in the address bar.', 'Компьютердегі Firefox сайттарды қосымша ретінде орнатпайды. Осы сілтемені Chrome немесе Edge-де ашыңыз: орнату белгішесі мекенжай жолағында пайда болады.')}</p>` + copy,
    desktop: () => li(L('Справа в адресной строке нажмите значок установки: экран со стрелкой вниз', 'Click the install icon at the right of the address bar: a screen with a down arrow', 'Мекенжай жолағының оң жағындағы орнату белгішесін басыңыз: төмен бағытталған көрсеткісі бар экран'),
      L('Нажмите «Установить»: UrbanTwin откроется в своём окне', 'Click Install: UrbanTwin opens in its own window', '«Орнату» түймесін басыңыз: UrbanTwin өз терезесінде ашылады'))
      + mu(L('Нет значка? Откройте меню браузера и найдите пункт «Установить»: в Edge он в разделе «Приложения». Если нет и его, приложение уже установлено.', 'No icon? Open the browser menu and look for Install: in Edge it is under Apps. If that is missing too, the app is already installed.', 'Белгіше жоқ па? Браузер мәзірін ашып, «Орнату» тармағын табыңыз: Edge-де ол «Қосымшалар» бөлімінде. Ол да болмаса, қосымша бұрын орнатылған.'))
  };
  const here = APP.here && !APP.prompt ? `<p><b>${L('Приложение уже установлено на этом устройстве.', 'The app is already installed on this device.', 'Қосымша бұл құрылғыда бұрыннан орнатылған.')}</b> ${L('Ищите значок UrbanTwin среди приложений.', 'Look for the UrbanTwin icon among your apps.', 'UrbanTwin белгішесін қосымшалардың арасынан іздеңіз.')}</p>` : '';
  dialog(k === 'ios' ? L('Установить на iPhone', 'Install on iPhone', 'iPhone-ға орнату') : L('Установить приложение', 'Install the app', 'Қосымшаны орнату'),
    here || (APP.prompt ? `<p>${L('Браузер готов: UrbanTwin будет открываться с главного экрана, на весь экран и без интернета.', 'The browser is ready: UrbanTwin will open from the home screen, full screen and offline.', 'Браузер дайын: UrbanTwin басты экраннан, толық экранда және интернетсіз ашылады.')}</p><button type="button" class="btn pri" data-act="install">${ico('get')}${L('Установить', 'Install', 'Орнату')}</button>` : steps[k]()), 'install');
}
async function copySite() {
  try { await navigator.clipboard.writeText(siteURL()); toast(L('Ссылка скопирована', 'Link copied', 'Сілтеме көшірілді')); }
  catch (e) { toast(siteURL(), 8000, true); }
}
// On a phone the app is offered once, after a while of use and when nothing else is open; closing it is remembered.
function offerShow(on) {
  const o = $('#offer');
  if (on) o.innerHTML = `<svg class="lgo" viewBox="0 0 79 96" aria-hidden="true"><use href="#utlogo"/></svg><p><b>UrbanTwin</b><span>${L('Работает без интернета', 'Works offline', 'Интернетсіз жұмыс істейді')}</span></p>
    <button type="button" class="btn pri" data-act="install">${L('Установить', 'Install', 'Орнату')}</button><button type="button" class="ib" data-act="offerno" aria-label="${L('Не сейчас', 'Not now', 'Қазір емес')}">${ico('close')}</button>`;
  o.hidden = !on;
}
function offerDone() { clearInterval(APP.timer); offerShow(false); if (!S.offered) { S.offered = true; saveState(); } }
function offerTick() {
  if (S.offered || APP.here || !canInstall() || !matchMedia('(pointer:coarse)').matches) return;
  const used = performance.now() - (TOUR.readyAt || Infinity) > APP.cfg.offer;
  const busy = TOUR.on || TOUR.fingers || E.fly || document.hidden || introState() !== 'done' || SH.on || S.chatOpen || S.sheet === 'full' || ['#welcome', '#search', '#dlg', '#cityMenu', '#langMenu', '#loading'].some(q => !$(q).hidden);
  if ((APP.prompt || used) && !busy) { offerShow(true); clearInterval(APP.timer); }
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
    <p class="mu">${L('Раз в день от самого приложения: в Chrome на Android и компьютере, когда приложение установлено, иначе — при первом открытии за день.', 'Once a day from the app itself: in Chrome on Android and computers when the app is installed, otherwise when you first open it that day.', 'Күніне бір рет қосымшаның өзінен: Android пен компьютердегі Chrome-да қосымша орнатылғанда, әйтпесе күннің алғашқы ашылуында.')}</p>` : ''}${canInstall() ? `
    <button type="button" class="btn" data-act="install">${ico('get')}${L('Установить приложение', 'Install the app', 'Қосымшаны орнату')}</button>` : ''}`);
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
function dialog(title, html, kind = '') {
  const d = $('#dlg');
  APP.dlg = kind;
  d.querySelector('.dbox').innerHTML = `<div class="dh"><h2 id="dlgT">${title}</h2><button type="button" class="ib" data-act="dlgclose" aria-label="${L('Закрыть', 'Close', 'Жабу')}">${ico('close')}</button></div>${html}`;
  if (d.hidden) APP.back = document.activeElement;
  d.hidden = false;
  const f = d.querySelector('.dbox a, .dbox button:not([data-act="dlgclose"])');
  if (f) f.focus();
}
function closeDialog() {
  const d = $('#dlg');
  if (d.hidden) return false;
  d.hidden = true; APP.dlg = '';
  if (APP.back && APP.back.focus) APP.back.focus();
  return true;
}
