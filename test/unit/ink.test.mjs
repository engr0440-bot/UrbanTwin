import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const I = load(['core.js'], ['inkFor', 'contrast'], { window: {} });

test('contrast: black on white is 21:1, white on white 1:1', () => {
  assert.ok(Math.abs(I.contrast('#000000', '#FFFFFF') - 21) < 1e-9);
  assert.ok(Math.abs(I.contrast('#FFFFFF', '#FFFFFF') - 1) < 1e-9);
});
test('inkFor reaches 4.5:1 on white for light ramp colours', () => {
  for (const c of ['#E9C46A', '#5BA89C', '#D9826A', '#9FC4D8', '#F1EEE6']) assert.ok(I.contrast(I.inkFor(c), '#FFFFFF') >= 4.5, c);
});
test('inkFor keeps a colour that already has enough contrast', () => assert.equal(I.inkFor('#076A9C').toUpperCase(), '#076A9C'));
test('inkFor keeps the hue family (stays reddish for a red)', () => {
  const h = I.inkFor('#D9826A'), r = parseInt(h.slice(1, 3), 16), g = parseInt(h.slice(3, 5), 16), b = parseInt(h.slice(5, 7), 16);
  assert.ok(r > g && r > b);
});
