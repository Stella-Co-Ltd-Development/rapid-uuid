import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const fixtures = fileURLToPath(new URL('./fixtures/', import.meta.url));

export function runFixture(name, args = [], options = {}) {
  const env = { ...process.env, ...options.env };
  delete env.NODE_TEST_CONTEXT;
  const child = spawnSync(process.execPath, [`${fixtures}${name}`, ...args], {
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
    env,
  });
  assert.equal(
    child.status,
    0,
    `Fixture ${name} exited with ${String(child.status)}\nstdout: ${child.stdout}\nstderr: ${child.stderr}`,
  );
  assert.equal(child.stderr, '', `Fixture ${name} wrote to stderr: ${child.stderr}`);
  return JSON.parse(child.stdout);
}
