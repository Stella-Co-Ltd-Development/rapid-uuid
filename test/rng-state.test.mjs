import assert from 'node:assert/strict';
import test from 'node:test';
import { runFixture } from './helpers.mjs';

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

test('T-06 import is lazy and first call fills the 65536-byte pool once', () => {
  const result = runFixture('rng-state.mjs', ['lazy']);
  assert.equal(result.callsAfterImport, 0);
  assert.equal(result.callsAfterFirst, 1);
  assert.deepEqual(result.lengths, [65536]);
  assert.equal(result.first, result.expectedFirst);
  assert.match(result.first, UUID_V4);
});

test('T-07 pool boundaries and block consumption order are exact', () => {
  const result = runFixture('rng-state.mjs', ['boundary']);
  assert.equal(result.allMatched, true);
  assert.deepEqual(result.lengths, [65536, 65536, 65536]);
  assert.deepEqual(result.counts, {
    0: 0,
    1: 1,
    4095: 1,
    4096: 1,
    4097: 2,
    8192: 2,
    8193: 3,
  });
  assert.deepEqual(
    result.samples.map((sample) => sample.n),
    [1, 2, 4095, 4096, 4097, 4098, 8191, 8192, 8193],
  );
  for (const sample of result.samples) {
    assert.equal(sample.actual, sample.expected);
    assert.equal(sample.calls, Math.ceil(sample.n / 4096));
  }
  const byCount = Object.fromEntries(result.samples.map((sample) => [sample.n, sample.actual]));
  assert.equal(new Set([byCount[4096], byCount[4097], byCount[8193]]).size, 3);
});

test('T-08 initial RNG failure throws and next call retries the fill', () => {
  const result = runFixture('rng-state.mjs', ['initial-failure']);
  assert.equal(result.caughtSame, true);
  assert.equal(result.calls, 2);
  assert.deepEqual(result.lengths, [65536, 65536]);
  assert.equal(result.second, result.expectedSecond);
  assert.match(result.second, UUID_V4);
});

test('T-09 partial overwrite failure discards partial and old pool data', () => {
  const result = runFixture('rng-state.mjs', ['partial-failure']);
  assert.equal(result.caughtSame, true);
  assert.equal(result.calls, 3);
  assert.deepEqual(result.lengths, [65536, 65536, 65536]);
  assert.equal(result.next, result.expectedNext);
  assert.notEqual(result.next, result.staleOld);
  assert.notEqual(result.next, result.partialFirst);
  assert.notEqual(result.staleOld, result.partialFirst);
  assert.match(result.next, UUID_V4);
});

test('T-10 thrown RNG sentinel object is propagated without wrapping', () => {
  const result = runFixture('rng-state.mjs', ['sentinel']);
  assert.equal(result.returnedUndefined, true);
  assert.equal(result.strictSame, true);
  assert.equal(result.caughtIsError, true);
  assert.equal(result.calls, 1);
});

test('T-11 previously returned strings remain immutable across refills', () => {
  const result = runFixture('rng-state.mjs', ['retained']);
  assert.equal(result.unchanged, true);
  assert.equal(result.totalGenerated, 12290);
  assert.equal(result.calls, 4);
  assert.deepEqual(
    result.saved.map((item) => item.n),
    [1, 17, 4096, 4097],
  );
  for (const item of result.saved) {
    assert.equal(typeof item.value, 'string');
    assert.equal(item.value, item.copy);
    assert.equal(item.value, item.expected);
    assert.match(item.value, UUID_V4);
  }
});
