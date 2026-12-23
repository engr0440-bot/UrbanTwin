import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

// Which steps to install the app are shown: decided by the browser the page runs in.
const nav = { userAgent: '', platform: 'Linux armv8l', maxTouchPoints: 5 };
const { browserOf } = load(['core.js', 'app.js'], ['browserOf'], { window: { THREE: {} }, navigator: nav });
const of = (ua, more = {}) => { Object.assign(nav, { userAgent: ua, platform: 'Linux armv8l', maxTouchPoints: 5 }, more); return browserOf(); };
const A = 'Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) ', W = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) ';
const M = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) ';

test('install steps: Android browsers', () => {
  assert.equal(of(A + 'Chrome/131.0.0.0 Mobile Safari/537.36'), 'chrome');
  assert.equal(of(A + 'SamsungBrowser/27.0 Chrome/125.0.0.0 Mobile Safari/537.36'), 'samsung');
  assert.equal(of(A + 'Chrome/130.0.0.0 YaBrowser/24.12.1 Mobile Safari/537.36'), 'other');
  assert.equal(of(A + 'Chrome/130.0.0.0 Mobile Safari/537.36 OPR/86.0'), 'other');
  assert.equal(of('Mozilla/5.0 (Android 14; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0'), 'other');
  assert.equal(of(A + 'Chrome/114.0.0.0 HuaweiBrowser/15.0.4 Mobile Safari/537.36'), 'other');
});
test('install steps: a page opened inside another app', () => {
  assert.equal(of('Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36'), 'inapp');
  assert.equal(of(A + 'Chrome/131.0.0.0 Mobile Safari/537.36 Instagram 360.0.0.30.109 Android'), 'inapp');
  assert.equal(of(A + 'Chrome/131.0.0.0 Mobile Safari/537.36 Telegram-Android/11.4.2'), 'inapp');
});
test('install steps: iPhone, iPad and computers', () => {
  assert.equal(of('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1', { platform: 'iPhone' }), 'ios');
  assert.equal(of(M + 'Version/18.1 Safari/605.1.15', { platform: 'MacIntel', maxTouchPoints: 5 }), 'ios', 'an iPad says it is a Mac');
  assert.equal(of(M + 'Version/18.1 Safari/605.1.15', { platform: 'MacIntel', maxTouchPoints: 0 }), 'safari');
  assert.equal(of(M + 'Chrome/131.0.0.0 Safari/537.36', { platform: 'MacIntel', maxTouchPoints: 0 }), 'desktop');
  assert.equal(of(W + 'Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0', { platform: 'Win32', maxTouchPoints: 0 }), 'desktop');
  assert.equal(of('Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0', { platform: 'Win32', maxTouchPoints: 0 }), 'firefox');
});
