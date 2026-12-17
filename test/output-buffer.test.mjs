import assert from 'node:assert/strict';
import test from 'node:test';
import { runFixture } from './helpers.mjs';

test('T-12 non-zero byteOffset output view preserves guard regions', () => {
  const result = runFixture('buffer-offset.mjs');
  assert.equal(result.templateUses, 1);
  assert.equal(result.fills, 1);
  assert.equal(result.delegation, 'delegation-check');
  assert.equal(result.uuid, '00112233-4455-4677-8899-aabbccddeeff');
  assert.equal(result.uuid, result.expected);
  assert.ok(result.byteOffset > 0);
  assert.equal(result.relativeOffset, 24);
  assert.equal(result.byteLength, 36);
  assert.equal(result.backingLength, 128);
  assert.equal(result.guardBeforeIntact, true);
  assert.equal(result.guardAfterIntact, true);
});
