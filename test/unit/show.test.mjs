import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const Sh = load(['show.js'], ['showSteps']);

test('intro, districts from the most to the least comfortable, final ranking', () => assert.deepEqual(
  Sh.showSteps([{ i: 0, idx: 40 }, { i: 1, idx: 80 }, { i: 2, idx: 60 }]),
  [{ t: 'intro' }, { t: 'd', i: 1 }, { t: 'd', i: 2 }, { t: 'd', i: 0 }, { t: 'final' }]));
test('no districts: intro and final only', () => assert.deepEqual(Sh.showSteps([]), [{ t: 'intro' }, { t: 'final' }]));
