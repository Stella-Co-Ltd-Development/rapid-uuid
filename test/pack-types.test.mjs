import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));

function withoutCoverageEnv() {
  const env = { ...process.env };
  delete env.NODE_V8_COVERAGE;
  delete env.NODE_TEST_CONTEXT;
  return env;
}

test('T-14 packed tarball works in an isolated runtime and TypeScript consumer', () => {
  const child = spawnSync(process.execPath, [join(root, 'scripts', 'verify-pack.mjs')], {
    cwd: root,
    encoding: 'utf8',
    env: withoutCoverageEnv(),
  });
  assert.equal(
    child.status,
    0,
    `verify-pack failed\nstdout: ${child.stdout}\nstderr: ${child.stderr}`,
  );
  const report = JSON.parse(
    readFileSync(join(root, 'artifacts', 'pack', 'pack-report.json'), 'utf8'),
  );
  assert.equal(report.status, 'PASS');
  assert.deepEqual(report.dry_run.files, report.allowed_files);
  assert.deepEqual(report.actual.files, report.allowed_files);
  assert.match(report.actual.tarball.sha256, /^[a-f0-9]{64}$/);
  assert.equal(report.consumer.runtime.exit_code, 0);
  assert.equal(report.consumer.runtime.result.onlyRootExport, true);
  assert.equal(report.consumer.runtime.result.uuidValid, true);
  assert.deepEqual(report.consumer.runtime.result.rejectedSubpaths, [
    '@xxvw/rapid-uuid/generator',
    '@xxvw/rapid-uuid/internal',
    '@xxvw/rapid-uuid/dist/index.js',
    '@xxvw/rapid-uuid/package.json',
  ]);
  assert.equal(report.consumer.runtime.result.requireRejected, true);
  assert.equal(report.consumer.types.exit_code, 0);
  assert.equal(report.consumer.types.result.publicTypesResolved, true);
  assert.equal(report.consumer.types.result.negativeCasesPassed, 6);
  assert.equal(report.package.name, '@xxvw/rapid-uuid');
  assert.equal(report.package.version, '0.1.0');
  assert.equal(report.package.license, 'MIT');
  assert.equal(report.package.runtime_dependencies_zero, true);
});

test('T-15 source and negative type tests resolve built public declarations', () => {
  const tsc = join(root, 'node_modules', 'typescript', 'bin', 'tsc');
  const child = spawnSync(
    process.execPath,
    [tsc, '--noEmit', '-p', join(root, 'tsconfig.json'), '--listFiles'],
    {
      cwd: root,
      encoding: 'utf8',
      env: withoutCoverageEnv(),
      maxBuffer: 8 * 1024 * 1024,
    },
  );
  assert.equal(child.status, 0, `tsc failed\nstdout: ${child.stdout}\nstderr: ${child.stderr}`);
  const listedFiles = child.stdout.split(/\r?\n/);
  const expectedFiles = [
    join(root, 'dist', 'index.d.ts'),
    join(root, 'test-types', 'positive.ts'),
    join(root, 'test-types', 'negative.ts'),
  ];
  for (const expected of expectedFiles) {
    assert.ok(
      listedFiles.some((entry) => entry.replaceAll('\\', '/') === expected.replaceAll('\\', '/')),
      `Expected tsc --listFiles to include ${expected}`,
    );
  }
});
