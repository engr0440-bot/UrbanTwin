// Russian interface texts that must not show up once the interface is in Kazakh: the fixed parts of every L(ru, en, kk)
// whose Kazakh differs, plus the Russian written straight into the page (labels the script is expected to replace).
const fs = require('fs');
const path = require('path');
const SRC = path.join(__dirname, '../../src');

// the arguments of a call whose '(' ends at index i, as source text
function argsAt(s, i) {
  const out = [];
  let start = i, depth = 0;
  const str = (j, q) => { j++; while (j < s.length && s[j] !== q) { if (s[j] === '\\') j++; j++; } return j + 1; };
  const tpl = j => {
    j++;
    while (j < s.length && s[j] !== '`') {
      if (s[j] === '\\') { j += 2; continue; }
      if (s[j] === '$' && s[j + 1] === '{') { j = expr(j + 2); continue; }
      j++;
    }
    return j + 1;
  };
  const expr = j => {
    let d = 0;
    while (j < s.length) {
      const c = s[j];
      if (c === "'" || c === '"') { j = str(j, c); continue; }
      if (c === '`') { j = tpl(j); continue; }
      if (c === '{') d++;
      else if (c === '}') { if (!d) return j + 1; d--; }
      j++;
    }
    return j;
  };
  while (i < s.length) {
    const c = s[i];
    if (c === "'" || c === '"') { i = str(i, c); continue; }
    if (c === '`') { i = tpl(i); continue; }
    if (c === '(' || c === '[' || c === '{') depth++;
    else if (c === ')' || c === ']' || c === '}') {
      if (!depth) { out.push(s.slice(start, i).trim()); return out; }
      depth--;
    } else if (c === ',' && !depth) { out.push(s.slice(start, i).trim()); start = i + 1; }
    i++;
  }
  return null;
}
// the fixed text of a string or template literal, split where code or markup sits; [] for anything else
function pieces(lit) {
  if (!lit) return [];
  let body;
  if (/^'.*'$/s.test(lit) || /^".*"$/s.test(lit)) body = lit.slice(1, -1).replace(/\\(.)/g, '$1');
  else if (/^`.*`$/s.test(lit)) body = lit.slice(1, -1).replace(/\$\{(?:[^{}]|\{[^{}]*\})*\}/g, '\u0000');
  else return [];
  return body.split(/\u0000|<[^>]*>|&[a-z]+;/).map(t => t.replace(/\s+/g, ' ').trim()).filter(Boolean);
}
const CYR = /[А-Яа-яЁё]/;
function ruOnly() {
  const found = new Set();
  for (const f of fs.readdirSync(SRC).filter(f => f.endsWith('.js') && f !== 'intro.js')) {
    const s = fs.readFileSync(path.join(SRC, f), 'utf8'), re = /(^|[^\w$.])L\(/g;
    let m;
    while ((m = re.exec(s))) {
      const a = argsAt(s, m.index + m[0].length);
      if (!a || a.length < 2) continue;
      const kk = new Set(pieces(a[2]));
      for (const p of pieces(a[0])) if (CYR.test(p) && p.length >= 8 && !kk.has(p)) found.add(p);
    }
  }
  // Russian written into the page markup: attribute values and text between tags
  const html = fs.readFileSync(path.join(SRC, 'index.html'), 'utf8').replace(/<script[\s\S]*?<\/script>|<meta[^>]*>|<title>[\s\S]*?<\/title>/g, '');
  for (const m of html.matchAll(/(?:aria-label|title|placeholder)="([^"]*)"|>([^<>]+)</g)) {
    const t = (m[1] || m[2] || '').replace(/\s+/g, ' ').trim();
    if (CYR.test(t) && t.length >= 6) found.add(t);
  }
  found.add('Объёмная модель города');
  return [...found];
}
module.exports = { ruOnly, argsAt, pieces };
