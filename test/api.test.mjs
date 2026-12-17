import assert from 'node:assert/strict';
import test from 'node:test';
import * as api from '../dist/index.js';
import { decodeUUID, referenceUUID } from './fixtures/reference.mjs';
import { t04Input, t05Base, t05Flip, t05IsFixedBit } from './fixtures/patterns.mjs';
import { runFixture } from './helpers.mjs';

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const FAST_UUID = api.fastUUID;

test('T-01 public API exposes only fastUUID and returns a string', () => {
  assert.deepEqual(Object.keys(api), ['fastUUID']);
  assert.equal(Object.hasOwn(api, 'default'), false);
  assert.equal(typeof FAST_UUID, 'function');
  assert.equal(typeof FAST_UUID(), 'string');
});

test('T-02 generated UUIDs have canonical lowercase v4 format', () => {
  for (let sample = 0; sample < 64; sample++) {
    const id = FAST_UUID();
    assert.match(id, UUID_V4);
    assert.equal(id.length, 36);
    assert.equal(id[8], '-');
    assert.equal(id[13], '-');
    assert.equal(id[18], '-');
    assert.equal(id[23], '-');
    assert.equal(id[14], '4');
    assert.ok(['8', '9', 'a', 'b'].includes(id[19]));
    assert.equal(id, id.toLowerCase());
  }
});

test('T-03 known vectors match complete handwritten UUID strings', () => {
  const vectors = [
    ['00000000000000000000000000000000', '00000000-0000-4000-8000-000000000000'],
    ['ffffffffffffffffffffffffffffffff', 'ffffffff-ffff-4fff-bfff-ffffffffffff'],
    ['00112233445566778899aabbccddeeff', '00112233-4455-4677-8899-aabbccddeeff'],
    ['000102030405060708090a0b0c0d0e0f', '00010203-0405-4607-8809-0a0b0c0d0e0f'],
    ['f0f1f2f3f4f5f6f7f8f9fafbfcfdfeff', 'f0f1f2f3-f4f5-46f7-b8f9-fafbfcfdfeff'],
    ['7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f7f', '7f7f7f7f-7f7f-4f7f-bf7f-7f7f7f7f7f7f'],
    ['80808080808080808080808080808080', '80808080-8080-4080-8080-808080808080'],
    ['00ff00ff00ff00ff00ff00ff00ff00ff', '00ff00ff-00ff-40ff-80ff-00ff00ff00ff'],
    ['aa55aa55aa55aa55aa55aa55aa55aa55', 'aa55aa55-aa55-4a55-aa55-aa55aa55aa55'],
  ];
  const result = runFixture('vectors.mjs', ['known', vectors.map(([input]) => input).join(',')]);
  assert.equal(result.calls, 1);
  assert.deepEqual(result.lengths, [65536]);
  assert.deepEqual(
    result.uuids,
    vectors.map(([, expected]) => expected),
  );
});

test('T-04 all 256 byte values at every one of 16 positions match independent reference', () => {
  const result = runFixture('vectors.mjs', ['all-bytes']);
  assert.equal(result.calls, 1);
  assert.deepEqual(result.lengths, [65536]);
  assert.equal(result.uuids.length, 4096);
  for (let block = 0; block < 4096; block++) {
    const expected = referenceUUID(t04Input(block));
    assert.equal(
      result.uuids[block],
      expected,
      `Mismatch at position ${String(Math.floor(block / 256))}, value ${String(block % 256)}`,
    );
  }
});

test('T-05 flipping each input bit preserves all 122 non-fixed bits', () => {
  const base = t05Base();
  const baseUUID = referenceUUID(base);
  const baseBytes = decodeUUID(baseUUID);
  const result = runFixture('vectors.mjs', ['bits']);
  assert.equal(result.uuids.length, 128);
  assert.equal(result.calls, 1);
  let fixedCount = 0;
  let mutableCount = 0;
  for (let bit = 0; bit < 128; bit++) {
    const actual = result.uuids[bit];
    if (t05IsFixedBit(bit)) {
      fixedCount += 1;
      assert.equal(actual, baseUUID, `Fixed bit ${String(bit)} changed output`);
      continue;
    }
    mutableCount += 1;
    assert.equal(actual, referenceUUID(t05Flip(bit)));
    const actualBytes = decodeUUID(actual);
    for (let byteIndex = 0; byteIndex < 16; byteIndex++) {
      const xor = baseBytes[byteIndex] ^ actualBytes[byteIndex];
      if (byteIndex === Math.floor(bit / 8)) {
        assert.equal(xor, 1 << bit % 8, `Bit ${String(bit)} did not map one-to-one`);
      } else {
        assert.equal(xor, 0, `Unrelated byte ${String(byteIndex)} changed for bit ${String(bit)}`);
      }
    }
  }
  assert.equal(fixedCount, 6);
  assert.equal(mutableCount, 122);
});

test('T-17 real RNG smoke sample produces valid unique values', () => {
  const seen = new Set();
  for (let index = 0; index < 20000; index++) {
    const id = FAST_UUID();
    assert.match(id, UUID_V4);
    assert.equal(id[14], '4');
    assert.ok(['8', '9', 'a', 'b'].includes(id[19]));
    seen.add(id);
  }
  assert.equal(seen.size, 20000);
});
