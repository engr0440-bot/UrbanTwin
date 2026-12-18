// ============ AI analyst ============
// Local mode: rule-based intents over the platform's own functions — every number comes from the model.
// Claude mode (inside Claude): the model calls the same functions as tools and never invents numbers.
function normKz(s) { return String(s).toLowerCase().replace(/ё/g, 'е').replace(/қ/g, 'к').replace(/ң/g, 'н').replace(/ғ/g, 'г').replace(/[үұ]/g, 'у').replace(/ө/g, 'о').replace(/ә/g, 'а').replace(/і/g, 'и').replace(/һ/g, 'х'); }
function stemKey(s) { s = normKz(s).replace(/район|ауданы|district/g, '').replace(/[^a-zа-я0-9 -]/g, '').trim(); return s.length > 5 ? s.slice(0, s.length - 2) : s.length > 3 ? s.slice(0, s.length - 1) : s; }
function findD(t) {
  const hits = [];
  CITY.ds.forEach((d, i) => {
    let best = -1;
    [d.ru, d.en, d.kk, translit(d.ru)].filter(Boolean).forEach(nm => { const k = stemKey(nm); if (k.length >= 3) { const p = t.indexOf(k); if (p >= 0 && (best < 0 || p < best)) best = p; } });
    if (best >= 0) hits.push([best, i]);
  });
  return [...new Set(hits.sort((a, b) => a[0] - b[0]).map(h => h[1]))];
}
const worstI = () => CITY.ds.reduce((w, d) => (d.idx < CITY.ds[w].idx ? d.i : w), 0);
const bestI = () => CITY.ds.reduce((w, d) => (d.idx > CITY.ds[w].idx ? d.i : w), 0);
const probList = d => diagnose(d).map(x => PROB[x.k].n(x.s).toLowerCase()).join(', ') || L('явных проблем нет', 'no flagged problems');
const NOTE = () => `<p class="note">${L('Воздух и жара по районам — оценки модели; эффект мер посчитан по линейным коэффициентам из статьи. Это ориентир, а не прогноз.', 'District air and heat are model estimates; measure effects use the paper’s linear coefficients. A guide, not a forecast.')}</p>`;

function aiSummary(i) {
  const d = CITY.ds[i], m = rankMeasures(i)[0];
  return { steps: [L('Нахожу район', 'Finding district'), L('Проверяю правила диагностики', 'Checking diagnostic rules')], sel: i,
    html: `<p><b>${esc(dl(d))}</b>: ${L('индекс комфорта', 'comfort index')} <b>${nf(d.idx, 0)}</b>, ${L(`${rankOf(i)}-е место из ${CITY.ds.length}`, `#${rankOf(i)} of ${CITY.ds.length}`)}.</p><ul>${MK.map(k => `<li>${MET[k].n()}: ${fmv(k, d[k])}</li>`).join('')}</ul><p>${L('Проблемы', 'Problems')}: ${probList(d)}. ${m && m.g > 0.05 ? L(`Больше всего даст: ${m.m.n().toLowerCase()} (+${nf(m.g, 1)} к индексу).`, `Biggest gain: ${m.m.n().toLowerCase()} (+${nf(m.g, 1)} to the index).`) : ''}</p>` };
}
function aiCompare(a, b) {
  const A = CITY.ds[a], B = CITY.ds[b], win = B.idx > A.idx ? B : A;
  return { steps: [L('Нахожу районы', 'Finding districts'), L('Сравниваю пять показателей', 'Comparing five indicators')], sel: a, cmp: b,
    html: `<p><b>${esc(dl(A))}</b> ${L('и', 'and')} <b>${esc(dl(B))}</b>:</p><ul>${MK.map(k => `<li>${MET[k].n()}: ${fmv(k, A[k])} / ${fmv(k, B[k])}</li>`).join('')}<li>${L('Индекс комфорта', 'Comfort index')}: <b>${nf(A.idx, 0)} / ${nf(B.idx, 0)}</b></li></ul><p>${L('Комфортнее', 'More comfortable')}: <b>${esc(dl(win))}</b>.</p>` };
}
function aiRank(worst) {
  const A = CITY.ds.slice().sort((x, y) => (worst ? x.idx - y.idx : y.idx - x.idx)).slice(0, 3);
  return { steps: [L('Считаю индекс по всем районам', 'Scoring every district')], sel: A[0].i,
    html: `<p>${worst ? L('Больше всего проблем:', 'Most problems:') : L('Самые комфортные:', 'Most comfortable:')}</p><ol>${A.map(d => `<li><b>${esc(dl(d))}</b> — ${L('индекс', 'index')} ${nf(d.idx, 0)}; ${probList(d)}</li>`).join('')}</ol>` };
}
function aiPlan(i) {
  const d = CITY.ds[i], ms = rankMeasures(i);
  return { steps: [L('Диагностика', 'Diagnosis') + ': ' + dl(d), L('Оцениваю четыре меры', 'Scoring four measures')], sel: i,
    html: `<p><b>${esc(dl(d))}</b>. ${L('Проблемы', 'Problems')}: ${probList(d)}.</p><p>${L('Меры по убыванию эффекта:', 'Measures by decreasing effect:')}</p><ol>${ms.map(x => `<li>${x.m.n()} — ${L('индекс', 'index')} ${sg(x.g, 1)}${Math.abs(x.dp) > 0.05 ? `, PM2.5 ${sg(x.dp, 1)}` : ''}${Math.abs(x.dl) > 0.05 ? L(`, поверхность ${sg(x.dl, 1)} °C`, `, surface ${sg(x.dl, 1)} °C`) : ''}</li>`).join('')}</ol>${NOTE()}` };
}
function aiWhatIf(i, sc) {
  const d = CITY.ds[i], s = applyMeasure(d, sc), c1 = comfort(s), parts = [];
  if (sc.dG) parts.push(L(`+${nf(sc.dG, 0)}% зелени`, `+${nf(sc.dG, 0)}% greenery`));
  if (sc.dT) parts.push(L(`+${nf(sc.dT, 0)}% охвата остановками`, `+${nf(sc.dT, 0)}% stop coverage`));
  if (sc.gas) parts.push(L('газ вместо угля в частных домах', 'gas instead of coal in private houses'));
  if (sc.roofs) parts.push(L('светлые кровли', 'cool roofs'));
  return { steps: [L('Нахожу район', 'Finding district'), L('Применяю коэффициенты модели', 'Applying model coefficients')], sel: i,
    html: `<p><b>${esc(dl(d))}</b>, ${parts.join(', ')}:</p><ul>${Math.abs(s.pm - d.pm) > 0.01 ? `<li>PM2.5: ${nf(d.pm, 1)} → <b>${nf(s.pm, 1)}</b> ${MET.pm.u()}</li>` : ''}${Math.abs(s.lst - d.lst) > 0.01 ? `<li>${L('Поверхность', 'Surface')}: <b>${sg(s.lst - d.lst, 1)} °C</b></li>` : ''}<li>${L('Индекс комфорта', 'Comfort index')}: ${nf(d.idx, 0)} → <b>${nf(c1, 0)}</b></li></ul>${NOTE()}` };
}
function aiTopic(i, k) {
  const d = CITY.ds[i], A = CITY.ds, r = A.slice().sort((a, b) => (b[k] - a[k]) * (BAD[k] ? 1 : -1)).findIndex(x => x.i === i) + 1;
  const txt = k === 'pm' ? L(`оценка PM2.5 — <b>${nf(d.pm, 1)} мкг/м³</b>, в ${nf(d.pm / WHO, 1)} раза выше нормы ВОЗ. Частные дома — ${nf(d.priv, 0)}% жилой застройки, промзоны — ${nf(d.ind, 1)}% площади.`, `estimated PM2.5 is <b>${nf(d.pm, 1)} µg/m³</b>, ${nf(d.pm / WHO, 1)}× the WHO guideline. Private houses are ${nf(d.priv, 0)}% of housing, industry ${nf(d.ind, 1)}% of land.`)
    : L(`поверхность летом <b>${sg(d.lst, 1)} °C</b> к среднему по городу. Застройка ${nf(d.dens, 0)}%, зелень ${nf(d.green, 0)}%.`, `the summer surface is <b>${sg(d.lst, 1)} °C</b> vs the city mean. Built-up ${nf(d.dens, 0)}%, greenery ${nf(d.green, 0)}%.`);
  const m = rankMeasures(i).sort((a, b) => (k === 'pm' ? a.dp - b.dp : a.dl - b.dl))[0];
  return { steps: [L('Смотрю показатель района', 'Reading the district value'), L('Сравниваю с городом', 'Comparing with the city')], sel: i,
    html: `<p><b>${esc(dl(d))}</b>: ${txt}</p><p>${L(`${r}-е место из ${A.length} по проблемности.`, `#${r} of ${A.length} by severity.`)} ${m ? L(`Сильнее всего поможет: ${m.m.n().toLowerCase()} (${k === 'pm' ? 'PM2.5 ' + sg(m.dp, 1) : sg(m.dl, 1) + ' °C'}).`, `Most effective: ${m.m.n().toLowerCase()} (${k === 'pm' ? 'PM2.5 ' + sg(m.dp, 1) : sg(m.dl, 1) + ' °C'}).`) : ''}</p>${NOTE()}` };
}
function aiHelp() {
  const w = CITY.ds[worstI()];
  return { steps: [], html: `<p>${L('Я отвечаю по данным карты и формулам модели. Например:', 'I answer from the map data and the model formulas. For example:')}</p><ul><li>${L('«Где хуже всего?»', '“Where is it worst?”')}</li><li>${L(`«Что поможет району ${esc(dl(w))}?»`, `“What helps ${esc(dl(w))}?”`)}</li><li>${L('«Сравни два района»', '“Compare two districts”')}</li><li>${L('«Есть ли связь зелени и жары?»', '“Is greenery linked to heat?”')}</li></ul>` };
}
function aiCorr() {
  const c = corrStat('green', 'lst');
  return { steps: [L('Считаю корреляцию по районам', 'Computing correlation across districts')], tab: 'ana',
    html: `<p>${L('Зелень и жара', 'Greenery and heat')}: r = <b>${nf(c.r, 2)}</b>, n = ${c.n}. ${L(`${rStrength(c.r)} связь`, `${rStrength(c.r)} link`)}.${c.n < 10 ? ' ' + L('Районов меньше 10 — это подсказка, а не вывод.', 'Fewer than 10 districts: a hint, not a conclusion.') : ''}</p><p class="note">${L('Жара здесь — оценка модели, частично построенная из зелени, поэтому связь отчасти заложена в модель.', 'Heat here is a model estimate partly built from greenery, so the link is partly built in.')}</p>` };
}
function aiLocal(q) {
  const raw = normKz(q), t = raw.replace(/pm\s?2[.,]5|pm\s?10/g, 'pm'), hits = findD(raw), has = re => re.test(t);
  const nm = t.match(/(\d{1,2}(?:[.,]\d)?)\s*%/), v = nm ? clamp(parseFloat(nm[1].replace(',', '.')), 1, 40) : 10;
  const mG = has(/зелен|озелен|дерев|парк|сквер|green|tree|park/), mT = has(/транспорт|автобус|остановк|transit|bus|stop/), mR = has(/кровл|крыш|roof/), mB = has(/котел|котл|газиф|отоплен|угол|уголь|печ|boiler|gasif|coal|stove/);
  const di = hits.length ? hits[0] : S.sel >= 0 ? S.sel : worstI();
  if (hits.length >= 2) return aiCompare(hits[0], hits[1]);
  if (has(/связ|коррел|зависим|correl|link|relat/)) return aiCorr();
  if (has(/хуже|худш|проблемн|грязн|worst|most polluted|problem/)) return aiRank(true);
  if (has(/лучш|чище всего|самый чист|комфортн|благоприят|best|cleanest|comfortable/)) return aiRank(false);
  if (has(/план|что делать|улучш|рекоменд|помо|как помочь|мер|plan|improve|recommend|help|measure/)) return aiPlan(di);
  if (has(/что если|что будет|что даст|if we|what if|would/) && (mG || mT || mR || mB)) return aiWhatIf(di, { dG: mG ? v : 0, dT: mT ? v : 0, roofs: mR, gas: mB });
  if (has(/смог|воздух|pm|частиц|дышать|air|smog|pollut|breath/)) return aiTopic(di, 'pm');
  if (has(/жар|тепл|остров|температур|heat|hot|temperature/)) return aiTopic(di, 'lst');
  if (hits.length) return aiSummary(di);
  return aiHelp();
}
function suggestions() {
  if (!CITY) return [];
  const A = CITY.ds, s = S.sel >= 0 ? A[S.sel] : A[worstI()], o = A[S.sel >= 0 && S.sel !== bestI() ? bestI() : A.findIndex(d => d !== s)] || A[0];
  return [L('Где хуже всего?', 'Where is it worst?'), L(`Что поможет району ${dl(s)}?`, `What helps ${dl(s)}?`), L(`Сравни ${dl(s)} и ${dl(o)}`, `Compare ${dl(s)} and ${dl(o)}`), L('Есть ли связь зелени и жары?', 'Is greenery linked to heat?')];
}

// ---------------- chat panel ----------------
let AIID = 0;
function msgHTML(m) {
  // a message slides in once, when it first appears; later updates of the same message stay put
  const nw = m._seen ? '' : ' new';
  m._seen = true;
  if (m.u != null) return `<div class="msg u${nw}">${esc(m.u)}</div>`;
  const n = (m.steps || []).length, done = m.claude ? m.done : m.shown >= n;
  const steps = n ? `<div class="steps">${m.steps.map((s, k) => (k <= m.shown || m.claude ? `<span class="${m.claude ? (k < n - 1 || m.done ? 'ok' : 'run') : k < m.shown ? 'ok' : 'run'}">${esc(s)}</span>` : '')).join('')}</div>` : '';
  const body = m.claude ? (m.text ? fmtClaude(m.text) : '') : done ? m.html : '';
  const extra = done && m.note ? `<p class="note">${esc(m.note)}</p>` : '';
  return `<div class="msg a${nw}" id="m${m.id}">${steps}${body}${extra}</div>`;
}
function fmtClaude(t) {
  const lines = esc(t).split(/\n/);
  let h = '', inL = false;
  for (const ln of lines) {
    const m = ln.match(/^\s*(?:[-•*]|\d+[.)])\s+(.*)/);
    if (m) { if (!inL) { h += '<ul>'; inL = true; } h += `<li>${m[1]}</li>`; }
    else { if (inL) { h += '</ul>'; inL = false; } if (ln.trim()) h += `<p>${ln.replace(/^#+\s*/, '')}</p>`; }
  }
  if (inL) h += '</ul>';
  return h.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
}
const chatEmpty = () => `<div class="msg a"><p>${L('Спросите о районах города. Я посчитаю ответ по данным карты и модели платформы.', 'Ask about the city’s districts. I will compute the answer from the map data and the platform’s model.')}</p></div>`;
function renderChatPanel() {
  const c = $('#chat');
  c.innerHTML = `<header><h2>${L('ИИ-аналитик', 'AI analyst')}</h2>${SAMPLE ? `<div class="mini" role="group" aria-label="${L('Режим', 'Mode')}"><button type="button" data-act="aimode:local" aria-pressed="${S.aiMode !== 'claude'}">${L('По формулам', 'Formulas')}</button><button type="button" data-act="aimode:claude" aria-pressed="${S.aiMode === 'claude'}">Claude</button></div>` : ''}<button type="button" class="ib" data-act="chat" aria-label="${L('Закрыть', 'Close')}">${ico('close')}</button></header>
  <div class="msgs" id="msgs" aria-live="polite">${S.chat.length ? S.chat.map(msgHTML).join('') : chatEmpty()}</div>
  <div class="chips">${suggestions().map(q => `<button type="button" class="chip" data-act="ask" data-q="${esc(q)}">${esc(q)}</button>`).join('')}</div>
  <form class="askf" id="askF"><input id="q" autocomplete="off" maxlength="300" placeholder="${L('Ваш вопрос', 'Your question')}" aria-label="${L('Вопрос аналитику', 'Question for the analyst')}"><button type="submit" class="btn pri" aria-label="${L('Отправить', 'Send')}">${ico('send')}</button></form>`;
  scrollChat();
}
function scrollChat() { const b = $('#msgs'); if (b) b.scrollTop = b.scrollHeight; }
function updMsg(m) { const el = $('#m' + m.id); if (el) { el.outerHTML = msgHTML(m); scrollChat(); } }
function toggleChat(on) {
  S.chatOpen = on == null ? !S.chatOpen : on;
  const c = $('#chat');
  c.hidden = !S.chatOpen;
  document.body.classList.toggle('chat-open', S.chatOpen);
  $('#bAsk').setAttribute('aria-expanded', String(S.chatOpen));
  // on narrower laptops the card folds while the chat is open, so the map and the lens bar keep room
  const bc = document.body.classList;
  if (S.chatOpen && !isPhone() && innerWidth < 1200 && !bc.contains('panel-min')) { bc.add('panel-min'); CHATFOLD = true; renderTop(); }
  else if (!S.chatOpen && CHATFOLD) { CHATFOLD = false; bc.remove('panel-min'); renderTop(); }
  if (S.chatOpen) { renderChatPanel(); setTimeout(() => { const q = $('#q'); if (q && !isPhone()) q.focus(); }, 30); }
  updOff();
  fitLens();
  if (E.ok) requestRender();
}
let CHATFOLD = false;
function askAI(q) {
  q = String(q || '').trim().slice(0, 300);
  if (!q || !CITY) return;
  if (!S.chatOpen) toggleChat(true);
  S.chat.push({ u: q });
  const id = ++AIID;
  if (S.aiMode === 'claude' && SAMPLE) {
    const m = { id, claude: true, text: '', steps: [L('Claude думает', 'Claude is thinking')], shown: 0, done: false };
    S.chat.push(m); renderChatPanel(); askClaude(q, m); return;
  }
  const r = aiLocal(q), m = Object.assign({ id, shown: 0 }, r);
  S.chat.push(m); renderChatPanel();
  if (r.cmp != null) S.cmp = r.cmp;
  if (r.sel != null && r.sel !== S.sel) selectD(r.sel, !isPhone());
  else if (r.cmp != null) renderPanel();
  if (r.tab) { S.tab = r.tab; renderPanel(); }
  const n = (r.steps || []).length, gap = reduceMotion() ? 0 : 280;
  const tick = () => { m.shown++; updMsg(m); if (m.shown < n) setTimeout(tick, gap); };
  if (n) setTimeout(tick, gap); else updMsg(m);
}
function aiTools(m) {
  const log = s => { m.steps.push(s); updMsg(m); };
  const r1 = x => Math.round(x * 10) / 10;
  const findI = name => {
    if (name == null || name === '') return S.sel >= 0 ? S.sel : worstI();
    const k = stemKey(String(name)), i = CITY.ds.findIndex(d => [d.ru, d.en, d.kk].filter(Boolean).some(n => stemKey(n) === k || normKz(n).includes(k) || k.includes(stemKey(n))));
    if (i < 0) throw new Error('Unknown district "' + name + '". Known: ' + CITY.ds.map(dn).join(', '));
    return i;
  };
  const pack = d => ({ pm25_ugm3_model: r1(d.pm), greenery_pct_map: r1(d.green), surface_heat_vs_city_c_model: r1(d.lst), stop_coverage_pct_map: r1(d.transit), built_up_pct_map: r1(d.dens), comfort_index: r1(d.idx), private_houses_pct: r1(d.priv), industrial_pct: r1(d.ind) });
  return [
    { name: 'city_overview', description: 'Every district of the current city with indicators (PM2.5 annual model estimate µg/m³; greenery, stop coverage and built-up share measured on the OpenStreetMap map, %; summer surface heat vs city mean °C, model), comfort index 0-100 and diagnosed problems.', inputSchema: { type: 'object', properties: {} },
      execute: () => { log('city_overview'); const lv = AIR[S.city] && AIR[S.city].st === 'ok' ? AIR[S.city] : null; return { city: cn(cityById(S.city)), who_pm25_guideline_ugm3: 5, kazakhstan_2025_pm25_ugm3: 23.4, districts: CITY.ds.map(d => ({ name: dl(d), ...pack(d), problems: diagnose(d).map(x => PROB[x.k].n(x.s)) })), live_now: lv && lv.pm != null ? { pm25_ugm3: lv.pm, time: lv.time, station: lv.place, source: 'web search by Claude' } : null }; } },
    { name: 'rank_measures', description: 'Four standard measures for one district (coal-to-gas for private houses, +10% greenery, +10% stop coverage, cool roofs) with comfort-index gain, PM2.5 and surface-heat change, using the paper’s linear coefficients.', inputSchema: { type: 'object', properties: { district: { type: 'string' } }, required: ['district'] },
      execute: a => { const i = findI(a.district); log('rank_measures · ' + dl(CITY.ds[i])); return rankMeasures(i).map(r => ({ measure: r.m.n(), comfort_gain: r1(r.g), pm25_change_ugm3: r1(r.dp), surface_heat_change_c: r1(r.dl) })); } },
    { name: 'compare_districts', description: 'Side-by-side indicators and comfort index of two districts.', inputSchema: { type: 'object', properties: { a: { type: 'string' }, b: { type: 'string' } }, required: ['a', 'b'] },
      execute: x => { const i = findI(x.a), j = findI(x.b); log('compare · ' + dl(CITY.ds[i]) + ' / ' + dl(CITY.ds[j])); return { a: { name: dl(CITY.ds[i]), ...pack(CITY.ds[i]) }, b: { name: dl(CITY.ds[j]), ...pack(CITY.ds[j]) } }; } },
    { name: 'correlation', description: 'Pearson r, n, 95% CI and p across districts for two indicators. Keys: pm, green, lst, transit, dens.', inputSchema: { type: 'object', properties: { x: { type: 'string', enum: MK }, y: { type: 'string', enum: MK } }, required: ['x', 'y'] },
      execute: a => { if (!MK.includes(a.x) || !MK.includes(a.y)) throw new Error('Use keys: ' + MK.join(', ')); log('correlation · ' + a.x + '/' + a.y); const c = corrStat(a.x, a.y); return { r: Math.round(c.r * 100) / 100, n: c.n, ci95: isFinite(c.lo) ? [Math.round(c.lo * 100) / 100, Math.round(c.hi * 100) / 100] : null, p: isFinite(c.p) ? Math.round(c.p * 1000) / 1000 : null, warning: c.n < 10 ? 'n < 10: unstable estimate' : null }; } }
  ];
}
async function askClaude(q, m) {
  const role = { res: L('житель', 'a resident'), stu: L('школьник или студент', 'a student'), pro: L('специалист акимата', 'a city official'), rsh: L('исследователь', 'a researcher') }[S.role || 'stu'];
  const sys = `You are the AI analyst of UrbanTwin, a digital twin of ${cn(cityById(S.city))} (Kazakhstan) built on the real OpenStreetMap map. Districts: ${CITY.ds.map(dn).join(', ')}.${S.sel >= 0 ? ' Selected: ' + dl(CITY.ds[S.sel]) + '.' : ''}
Rules: 1) Every number must come from a tool result; never invent or recompute numbers. 2) Greenery, stop coverage and built-up share are measured on the map; PM2.5 and surface heat by district are model estimates — say so in one short phrase when you use them. 3) Answer in ${S.lang === 'en' ? 'English' : 'Russian'}, 3–7 sentences or a short list, no tables or headings; **bold** and "- " lists are fine. 4) The user is ${role}: adapt depth and wording.`;
  const prev = [];
  for (let k = 0; k < S.chat.length - 2; k++) { const a = S.chat[k], b = S.chat[k + 1]; if (a.u != null && b && b.u == null) prev.push({ role: 'user', content: a.u }, { role: 'assistant', content: b.claude ? b.text || '…' : (b.html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() || '…' }); }
  try {
    const res = await SAMPLE([...prev.slice(-6), { role: 'user', content: sys + '\n\nQuestion: ' + q }], { tools: aiTools(m), modelTier: 'default', cache: false, onText: ({ text }) => { m.text = text; updMsg(m); } });
    m.text = res.text || m.text; m.done = true; m.steps.push(L('Готово', 'Done')); updMsg(m);
  } catch (e) {
    const code = e && e.code;
    if (code === 'not_granted') { SAMPLE = null; S.aiMode = 'local'; }
    const r = aiLocal(q);
    Object.assign(m, { claude: false, steps: r.steps, html: r.html, shown: (r.steps || []).length, note: code === 'rate_limited' ? L('Лимит запросов к Claude — ниже ответ по формулам.', 'Claude rate limit reached — below is the formula-based answer.') : L('Claude сейчас недоступен — ниже ответ по формулам.', 'Claude is unavailable — below is the formula-based answer.') });
    renderChatPanel();
  }
}
