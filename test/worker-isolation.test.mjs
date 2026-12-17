import assert from 'node:assert/strict';
import test from 'node:test';
import { Worker } from 'node:worker_threads';
import { fillBlockBytes } from './fixtures/patterns.mjs';
import { referenceUUID } from './fixtures/reference.mjs';

function runWorker(id) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./fixtures/worker.mjs', import.meta.url), {
      workerData: { id },
    });
    let message;
    worker.on('message', (value) => {
      message = value;
    });
    worker.on('error', reject);
    worker.on('exit', (code) => {
      if (code !== 0) {
        reject(new Error(`Worker ${String(id)} exited with code ${String(code)}`));
      } else if (!message) {
        reject(new Error(`Worker ${String(id)} returned no result`));
      } else {
        resolve(message);
      }
    });
  });
}

test('T-13 workers keep independent generator state and refill counts', async () => {
  const results = await Promise.all([runWorker(1), runWorker(2)]);
  for (const result of results) {
    assert.equal(result.ok, true, result.error);
    assert.equal(result.calls, 2);
    assert.deepEqual(result.lengths, [65536, 65536]);
    for (const n of [1, 4096, 4097]) {
      const fillIndex = result.workerId * 100 + Math.ceil(n / 4096);
      const expected = referenceUUID(fillBlockBytes(fillIndex, (n - 1) % 4096));
      assert.equal(
        result.samples[n],
        expected,
        `Worker ${String(result.workerId)} sample ${String(n)}`,
      );
    }
  }
  for (const n of [1, 4096, 4097]) {
    assert.notEqual(results[0].samples[n], results[1].samples[n]);
  }
});
