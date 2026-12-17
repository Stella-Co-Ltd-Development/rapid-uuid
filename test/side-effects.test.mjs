import assert from 'node:assert/strict';
import test from 'node:test';
import { runFixture } from './helpers.mjs';

test('T-16 import and generation avoid spied side effects and global mutation', () => {
  const result = runFixture('side-effects.mjs');
  assert.equal(result.windowError, null);
  assert.equal(result.generated, 4097);
  assert.equal(result.fillCalls, 2);
  assert.equal(result.stdoutWrites, 0);
  assert.equal(result.stderrWrites, 0);
  assert.deepEqual(result.violations, {});
  assert.equal(result.globalsUnchanged, true);
  assert.equal(result.prototypesUnchanged, true);
  assert.equal(result.envUnchanged, true);
  assert.ok(result.spied.timers > 0);
  assert.ok(result.spied.fileWrites > 0);
  assert.ok(result.spied.network > 0);
});
