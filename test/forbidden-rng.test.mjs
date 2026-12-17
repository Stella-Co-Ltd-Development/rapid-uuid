import assert from 'node:assert/strict';
import test from 'node:test';
import { runFixture } from './helpers.mjs';

test('T-18 prohibited RNG, time and fallback APIs are never used', () => {
  const result = runFixture('forbidden-rng.mjs');
  assert.equal(result.windowError, null);
  assert.equal(result.generated, 8192);
  assert.equal(result.fillCalls, 3);
  assert.deepEqual(result.fillLengths, [65536, 65536, 65536]);
  assert.equal(result.firstUuid, result.expectedFirst);
  assert.equal(result.postRefillUuid, result.expectedPostRefill);
  assert.notEqual(result.firstUuid, result.postRefillUuid);
  assert.equal(result.sentinelSame, true);
  assert.equal(result.failedReturned, false);
  assert.deepEqual(result.forbidden, {});
  for (const name of [
    'Math.random',
    'crypto.randomUUID',
    'crypto.randomBytes',
    'Date.now',
    'performance.now',
    'process.hrtime',
  ]) {
    assert.ok(result.patched.includes(name), `Expected forbidden spy: ${name}`);
  }
});
