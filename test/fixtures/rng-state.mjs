import assert from 'node:assert/strict';
import { installRandomFill } from './install-rng.mjs';
import { fillBlockBytes, fillPattern, POOL_BYTES } from './patterns.mjs';
import { referenceUUID } from './reference.mjs';

const scenario = process.argv[2];
let calls = 0;
let fillImpl = () => {
  throw new Error('RNG mock was not configured');
};

const restoreRng = installRandomFill((buffer, offset, size) => {
  calls += 1;
  fillImpl(buffer, offset, size);
  return buffer;
});

let output;
try {
  if (scenario === 'lazy') {
    const { fastUUID } = await import('../../dist/index.js');
    const callsAfterImport = calls;
    const lengths = [];
    fillImpl = (buffer, offset, size) => {
      lengths.push(buffer.length);
      assert.equal(offset, undefined);
      assert.equal(size, undefined);
      buffer.set(fillPattern(1));
    };
    const first = fastUUID();
    output = {
      callsAfterImport,
      callsAfterFirst: calls,
      lengths,
      first,
      expectedFirst: referenceUUID(fillBlockBytes(1, 0)),
    };
  } else if (scenario === 'boundary') {
    const lengths = [];
    fillImpl = (buffer) => {
      lengths.push(buffer.length);
      buffer.set(fillPattern(calls));
    };
    const { fastUUID } = await import('../../dist/index.js');
    const counts = new Map([[0, calls]]);
    const samples = [];
    const sampled = new Set([1, 2, 4095, 4096, 4097, 4098, 8191, 8192, 8193]);
    for (let n = 1; n <= 8193; n++) {
      const actual = fastUUID();
      const fillIndex = Math.ceil(n / 4096);
      const expected = referenceUUID(fillBlockBytes(fillIndex, (n - 1) % 4096));
      assert.equal(actual, expected, `Boundary output mismatch at generation ${String(n)}`);
      assert.equal(calls, fillIndex, `Fill count mismatch at generation ${String(n)}`);
      if (sampled.has(n)) {
        samples.push({ n, actual, expected, calls });
      }
      if ([1, 4095, 4096, 4097, 8192, 8193].includes(n)) {
        counts.set(n, calls);
      }
    }
    output = { lengths, counts: Object.fromEntries(counts), samples, allMatched: true };
  } else if (scenario === 'initial-failure') {
    const sentinel = new Error('initial-rng-failure');
    const lengths = [];
    fillImpl = (buffer) => {
      lengths.push(buffer.length);
      if (calls === 1) {
        throw sentinel;
      }
      buffer.set(fillPattern(2));
    };
    const { fastUUID } = await import('../../dist/index.js');
    assert.equal(calls, 0);
    let caught;
    let returned;
    try {
      returned = fastUUID();
    } catch (error) {
      caught = error;
    }
    assert.equal(returned, undefined);
    assert.equal(caught, sentinel);
    const second = fastUUID();
    output = {
      caughtSame: caught === sentinel,
      calls,
      lengths,
      second,
      expectedSecond: referenceUUID(fillBlockBytes(2, 0)),
    };
  } else if (scenario === 'partial-failure') {
    const sentinel = new Error('partial-rng-failure');
    const lengths = [];
    fillImpl = (buffer) => {
      lengths.push(buffer.length);
      if (calls === 1) {
        buffer.set(fillPattern(1));
      } else if (calls === 2) {
        fillPattern(99)
          .subarray(0, POOL_BYTES / 2)
          .copy(buffer, 0);
        throw sentinel;
      } else {
        buffer.set(fillPattern(3));
      }
    };
    const { fastUUID } = await import('../../dist/index.js');
    for (let n = 1; n <= 4096; n++) {
      assert.equal(fastUUID(), referenceUUID(fillBlockBytes(1, n - 1)));
    }
    assert.equal(calls, 1);
    let caught;
    let returned;
    try {
      returned = fastUUID();
    } catch (error) {
      caught = error;
    }
    assert.equal(returned, undefined);
    assert.equal(caught, sentinel);
    assert.equal(calls, 2);
    const next = fastUUID();
    const expectedNext = referenceUUID(fillBlockBytes(3, 0));
    const staleOld = referenceUUID(fillBlockBytes(1, 0));
    const partialFirst = referenceUUID(fillPattern(99).subarray(0, 16));
    assert.equal(next, expectedNext);
    output = {
      caughtSame: caught === sentinel,
      calls,
      lengths,
      next,
      expectedNext,
      staleOld,
      partialFirst,
    };
  } else if (scenario === 'sentinel') {
    const sentinel = new Error('sentinel-rng-failure');
    fillImpl = () => {
      throw sentinel;
    };
    const { fastUUID } = await import('../../dist/index.js');
    let caught;
    let returned;
    try {
      returned = fastUUID();
    } catch (error) {
      caught = error;
    }
    output = {
      returnedUndefined: returned === undefined,
      strictSame: caught === sentinel,
      caughtIsError: caught instanceof Error,
      calls,
    };
  } else if (scenario === 'retained') {
    fillImpl = (buffer) => {
      buffer.set(fillPattern(calls));
    };
    const { fastUUID } = await import('../../dist/index.js');
    const saved = [];
    const tracked = new Set([1, 17, 4096, 4097]);
    for (let n = 1; n <= 12290; n++) {
      const value = fastUUID();
      const fillIndex = Math.ceil(n / 4096);
      assert.equal(value, referenceUUID(fillBlockBytes(fillIndex, (n - 1) % 4096)));
      if (tracked.has(n)) {
        saved.push({
          n,
          value,
          copy: `${value}`,
          expected: referenceUUID(fillBlockBytes(fillIndex, (n - 1) % 4096)),
        });
      }
      for (const item of saved) {
        assert.equal(typeof item.value, 'string');
        assert.equal(item.value, item.copy);
        assert.equal(item.value, item.expected);
      }
    }
    output = { saved, calls, totalGenerated: 12290, unchanged: true };
  } else {
    throw new Error(`Unknown scenario: ${String(scenario)}`);
  }
} finally {
  restoreRng();
}

process.stdout.write(JSON.stringify(output));
