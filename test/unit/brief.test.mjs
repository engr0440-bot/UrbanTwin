import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const B = load(['brief.js'], ['dayBrief', 'forecastDays', 'forecastURLs', 'briefNote', 'icsFeed', 'wmoText'], {});

// one day as Open-Meteo gives it: daily arrays plus hourly PM2.5 (the day's highest hour counts)
const W = { daily: { time: ['2026-12-20', '2026-12-21'], temperature_2m_max: [-5.4, 2.1], temperature_2m_min: [-12.2, -3], precipitation_sum: [6.1, 0], wind_speed_10m_max: [8.3, 16.2], uv_index_max: [0.9, 1.2], weather_code: [73, 3] } };
const A = { hourly: { time: ['2026-12-20T06:00', '2026-12-20T09:00', '2026-12-21T09:00'], pm2_5: [31.5, 48.7, 12.4] } };

test('forecast days from the two Open-Meteo answers, with the day’s highest PM2.5', () => {
  const d = B.forecastDays(W, A);
  assert.equal(d.length, 2);
  assert.deepEqual(d[0], { date: '2026-12-20', tmin: -12.2, tmax: -5.4, pr: 6.1, wind: 8.3, uv: 0.9, code: 73, pm: 48.7 });
  assert.equal(d[1].pm, 12.4);
  assert.deepEqual(B.forecastDays({}, null), []);
});

test('the day in one line: temperatures, sky, wind, air against the WHO daily guideline', () => {
  const d = B.forecastDays(W, A)[0];
  assert.equal(B.dayBrief(d, 'ru').line, '−12…−5°, снег, ветер до 8 м/с, PM2.5 до 49 — в 3,2 раза выше суточной нормы ВОЗ');
  assert.equal(B.dayBrief(d, 'en').line, '−12…−5°, snow, wind up to 8 m/s, PM2.5 up to 49 — 3.2× the WHO daily guideline');
  assert.equal(B.dayBrief(d, 'kk').line, '−12…−5°, қар, жел ең көбі 8 м/с, PM2.5 ең көбі 49 — ДДСҰ тәуліктік нормасынан 3,2 есе жоғары');
});

test('advice: the most serious first, at most two', () => {
  const d = B.forecastDays(W, A)[0];
  const ru = B.dayBrief(d, 'ru');
  assert.equal(ru.level, 'bad');
  assert.deepEqual(ru.advice, ['Воздух грязный: на улице лучше в маске, особенно утром и вечером.', 'Снегопад: заложите больше времени на дорогу.']);
  const calm = B.dayBrief({ tmin: 12, tmax: 24, code: 1, pr: 0, wind: 3, uv: 4, pm: 8 }, 'kk');
  assert.equal(calm.level, 'ok');
  assert.deepEqual(calm.advice, ['Ауа таза — серуендеуге жақсы күн.']);
  const frost = B.dayBrief({ tmin: -31, tmax: -22, code: 0, pr: 0, wind: 4, uv: 0, pm: 9 }, 'en');
  assert.equal(frost.advice[0], 'Severe frost: cover your face and hands, keep outdoor time short.');
  const heat = B.dayBrief({ tmin: 22, tmax: 37, code: 0, pr: 0, wind: 16, uv: 9, pm: 20 }, 'ru');
  assert.deepEqual(heat.advice, ['Сильная жара: пейте воду, с 12 до 17 часов лучше в помещении.', 'Сильный ветер: осторожно у деревьев и рекламных щитов.']);
});

test('a day without air data still reads well', () => {
  const b = B.dayBrief({ tmin: -3, tmax: 2, code: 3, pr: 0, wind: 16.2, uv: 1, pm: null }, 'ru');
  assert.equal(b.line, '−3…2°, пасмурно, ветер до 16 м/с');
  assert.equal(b.advice[0], 'Сильный ветер: осторожно у деревьев и рекламных щитов.');
});

test('the notification: city and day in the title, the line and the first advice in the body', () => {
  const d = B.forecastDays(W, A)[0], n = B.briefNote('Өскемен', d, 'kk');
  assert.equal(n.title, 'Өскемен · бүгін');
  assert.ok(n.body.startsWith('−12…−5°, қар') && n.body.includes('Ауа лас'), n.body);
});

test('sky words for every weather code group', () => {
  assert.equal(B.wmoText(0, 'ru'), 'ясно');
  assert.equal(B.wmoText(45, 'kk'), 'тұман');
  assert.equal(B.wmoText(63, 'en'), 'rain');
  assert.equal(B.wmoText(96, 'ru'), 'гроза');
});

test('both requests ask for today and the week ahead in local time', () => {
  const [w, a] = B.forecastURLs([49.97, 43.24], [82.61, 76.88]);
  assert.match(w, /latitude=49\.97,43\.24&longitude=82\.61,76\.88/);
  assert.match(w, /daily=temperature_2m_max,temperature_2m_min,precipitation_sum,wind_speed_10m_max,uv_index_max,weather_code/);
  assert.match(w, /timezone=auto/);
  assert.match(a, /hourly=pm2_5/);
});

test('calendar feed: one 08:00 event a day (UTC+5) with an alert, valid lines', () => {
  const days = B.forecastDays(W, A), ics = B.icsFeed({ id: 'oskemen', name: 'Өскемен' }, days, 'kk', 'https://example.org/UrbanTwin/', new Date(Date.UTC(2026, 11, 20, 1, 17)));
  assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n') && ics.endsWith('END:VCALENDAR\r\n'));
  assert.equal((ics.match(/BEGIN:VEVENT/g) || []).length, 2);
  assert.equal((ics.match(/BEGIN:VALARM/g) || []).length, 2);
  assert.match(ics, /DTSTART:20261220T030000Z/);
  assert.match(ics, /UID:urbantwin-oskemen-kk-20261220@/);
  assert.match(ics, /SUMMARY:Өскемен: −12…−5°\\, қар/);
  assert.match(ics, /URL:https:\/\/example\.org\/UrbanTwin\/#oskemen/);
  // no line longer than 75 bytes, continuation lines start with a space
  for (const ln of ics.split('\r\n')) assert.ok(new TextEncoder().encode(ln).length <= 75, 'long line: ' + ln);
  assert.ok(ics.includes('\r\n '), 'long values are folded');
});
