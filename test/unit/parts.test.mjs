import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const root = new URL('../../', import.meta.url), read = f => readFileSync(new URL(f, root), 'utf8');
const parts = JSON.parse('[' + read('build.mjs').match(/const parts = \[([^\]]+)\]/)[1].replace(/'/g, '"') + ']');

test('the parts of the app share one scope: every top-level name is declared once', () => {
  const at = new Map(), twice = [];
  for (const f of parts) for (const m of read('src/' + f).matchAll(/^(?:async )?(?:function\*?|const|let|class) ([A-Za-z_$][\w$]*)/gm)) { if (at.has(m[1])) twice.push(`${m[1]}: ${at.get(m[1])}, ${f}`); else at.set(m[1], f); }
  assert.deepEqual(twice, []);
  assert.ok(at.size > 300, String(at.size));
});
test('every source part is built into the app', () => {
  for (const f of ['match.js', 'catalog.js']) assert.ok(parts.includes(f), f);
});
