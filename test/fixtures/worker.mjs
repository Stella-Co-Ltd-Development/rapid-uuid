import assert from 'node:assert/strict';
import { workerData, parentPort } from 'node:worker_threads';
import { installRandomFill } from './install-rng.mjs';
import { fillBlockBytes, fillPattern } from './patterns.mjs';
import { referenceUUID } from './reference.mjs';

const workerId = workerData.id;
let calls = 0;
const lengths = [];
const restoreRng = installRandomFill((buffer) => {
  calls += 1;
  lengths.push(buffer.length);
  buffer.set(fillPattern(workerId * 100 + calls));
  return buffer;
});

let output;
try {
  const { fastUUID } = await import('../../dist/index.js');
  const samples = {};
  for (let n = 1; n <= 4097; n++) {
    const actual = fastUUID();
    const fillIndex = calls;
    const expected = referenceUUID(fillBlockBytes(workerId * 100 + fillIndex, (n - 1) % 4096));
    assert.equal(actual, expected, `Worker ${String(workerId)} mismatch at ${String(n)}`);
    if (n === 1 || n === 4096 || n === 4097) {
      samples[n] = actual;
    }
  }
  output = { ok: true, workerId, calls, lengths, samples };
} catch (error) {
  output = { ok: false, workerId, error: error instanceof Error ? error.message : String(error) };
} finally {
  restoreRng();
}

parentPort.postMessage(output);
parentPort.close();
