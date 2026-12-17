import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const root = fileURLToPath(new URL('../', import.meta.url));
const coverage = process.argv.includes('--coverage');
const testDir = join(root, 'test');
const testFiles = (await readdir(testDir))
  .filter((name) => name.endsWith('.test.mjs'))
  .sort()
  .map((name) => join(testDir, name));
const expectedIds = Array.from(
  { length: 18 },
  (_, index) => `T-${String(index + 1).padStart(2, '0')}`,
);

assert.ok(testFiles.length > 0, 'No test files were found.');

const artifactsDir = join(root, 'artifacts');
await mkdir(artifactsDir, { recursive: true });

function baseEnv() {
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  delete env.NODE_V8_COVERAGE;
  return env;
}

function parseTap(output) {
  const passedIds = new Set();
  for (const match of output.matchAll(/^ok \d+ - (T-\d{2})\b/gm)) {
    passedIds.add(match[1]);
  }
  const summary = {};
  for (const key of ['tests', 'pass', 'fail', 'cancelled', 'skipped', 'todo']) {
    const match = output.match(new RegExp(`^# ${key} (\\d+)$`, 'm'));
    if (match) {
      summary[key] = Number(match[1]);
    }
  }
  return { passedIds, summary };
}

async function runTestFile(file, env) {
  const child = spawnSync(process.execPath, ['--test', '--test-reporter=tap', file], {
    cwd: root,
    encoding: 'utf8',
    env,
    maxBuffer: 64 * 1024 * 1024,
    timeout: 300000,
  });
  const output = `${child.stdout ?? ''}${child.stderr ?? ''}`;
  if (output.length > 0) {
    process.stdout.write(output);
  }
  assert.equal(child.error, undefined, `Failed to run ${file}: ${child.error?.message ?? ''}`);
  assert.equal(child.status, 0, `${file} exited with status ${String(child.status)}\n${output}`);
  const parsed = parseTap(child.stdout ?? '');
  assert.ok((parsed.summary.tests ?? 0) > 0, `${file} reported no tests.`);
  assert.equal(parsed.summary.fail ?? 0, 0, `${file} reported failures.`);
  assert.equal(parsed.summary.cancelled ?? 0, 0, `${file} reported cancelled tests.`);
  assert.equal(parsed.summary.skipped ?? 0, 0, `${file} reported skipped tests.`);
  assert.equal(parsed.summary.todo ?? 0, 0, `${file} reported todo tests.`);
  return {
    file: file.slice(root.length).replaceAll('\\', '/'),
    status: child.status,
    tests: parsed.summary.tests ?? 0,
    passed_ids: [...parsed.passedIds].sort(),
  };
}

function findLineStarts(source) {
  const starts = [0];
  for (let index = 0; index < source.length; index++) {
    if (source.charCodeAt(index) === 10) {
      starts.push(index + 1);
    }
  }
  return starts;
}

function lineAtOffset(lineStarts, offset) {
  let low = 0;
  let high = lineStarts.length - 1;
  while (low <= high) {
    const middle = Math.floor((low + high) / 2);
    if (lineStarts[middle] <= offset) {
      low = middle + 1;
    } else {
      high = middle - 1;
    }
  }
  return high + 1;
}

function executableLines(source) {
  const scanner = ts.createScanner(
    ts.ScriptTarget.ES2022,
    false,
    ts.LanguageVariant.Standard,
    source,
  );
  const lineStarts = findLineStarts(source);
  const lines = new Set();
  let token = scanner.scan();
  while (token !== ts.SyntaxKind.EndOfFileToken) {
    if (
      token !== ts.SyntaxKind.WhitespaceTrivia &&
      token !== ts.SyntaxKind.NewLineTrivia &&
      token !== ts.SyntaxKind.SingleLineCommentTrivia &&
      token !== ts.SyntaxKind.MultiLineCommentTrivia
    ) {
      lines.add(lineAtOffset(lineStarts, scanner.getTokenPos()));
    }
    token = scanner.scan();
  }
  return [...lines].sort((a, b) => a - b);
}

function normalizeCoveredPath(url) {
  const raw = url.startsWith('file:') ? fileURLToPath(url) : url;
  const resolved = resolve(raw);
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

async function collectCoverage(rawDir, targets) {
  const targetMap = new Map(
    targets.map((target) => [
      normalizeCoveredPath(target.path),
      {
        path: target.path,
        relative: target.relative,
        source: target.source,
        functions: new Map(),
      },
    ]),
  );
  const coverageFiles = (await readdir(rawDir)).filter((name) => name.endsWith('.json')).sort();
  let rawFilesWithTargets = 0;

  for (const name of coverageFiles) {
    const parsed = JSON.parse(await readFile(join(rawDir, name), 'utf8'));
    let matchedAny = false;
    for (const script of parsed.result ?? []) {
      const target = targetMap.get(normalizeCoveredPath(script.url));
      if (!target) {
        continue;
      }
      matchedAny = true;
      for (const fn of script.functions ?? []) {
        if (!Array.isArray(fn.ranges) || fn.ranges.length === 0) {
          continue;
        }
        const first = fn.ranges[0];
        const fnKey = `${fn.functionName}:${first.startOffset}:${first.endOffset}`;
        let entry = target.functions.get(fnKey);
        if (!entry) {
          entry = {
            name: fn.functionName || '(anonymous)',
            start: first.startOffset,
            end: first.endOffset,
            ranges: new Map(),
          };
          target.functions.set(fnKey, entry);
        }
        for (const range of fn.ranges) {
          const rangeKey = `${range.startOffset}:${range.endOffset}`;
          const existing = entry.ranges.get(rangeKey);
          if (existing) {
            existing.count += range.count;
          } else {
            entry.ranges.set(rangeKey, {
              start: range.startOffset,
              end: range.endOffset,
              count: range.count,
            });
          }
        }
      }
    }
    if (matchedAny) {
      rawFilesWithTargets += 1;
    }
  }

  const report = {
    raw_coverage_files: coverageFiles.length,
    raw_files_with_targets: rawFilesWithTargets,
    targets: [],
  };
  let totalLines = 0;
  let coveredLines = 0;
  let totalBranches = 0;
  let coveredBranches = 0;
  let totalFunctions = 0;
  let coveredFunctions = 0;

  for (const target of targets) {
    const collected = targetMap.get(normalizeCoveredPath(target.path));
    assert.ok(collected, `Coverage target was not registered: ${target.path}`);
    assert.ok(
      collected.functions.size > 0,
      `No V8 coverage was recorded for ${target.relative}. Coverage cannot be reported as complete.`,
    );

    const allRanges = [];
    const functionResults = [];
    for (const fn of collected.functions.values()) {
      const ranges = [...fn.ranges.values()];
      const functionCount = ranges[0].count;
      totalFunctions += 1;
      if (functionCount > 0) {
        coveredFunctions += 1;
      }
      functionResults.push({
        name: fn.name,
        start: fn.start,
        end: fn.end,
        count: functionCount,
        covered: functionCount > 0,
      });
      for (const range of ranges) {
        allRanges.push({
          start: range.start,
          end: range.end,
          count: range.count,
          functionName: fn.name,
          topLevel: range.start === fn.start && range.end === fn.end,
        });
      }
    }

    allRanges.sort((a, b) => a.end - a.start - (b.end - b.start) || a.start - b.start);
    function countAt(offset) {
      for (const range of allRanges) {
        if (range.start <= offset && offset < range.end) {
          return range.count;
        }
      }
      return 0;
    }

    const lines = executableLines(target.source);
    const lineResults = lines.map((line) => {
      const start = findLineStartOffset(target.source, line);
      let cursor = start;
      while (cursor < target.source.length && /\s/.test(target.source[cursor])) {
        cursor += 1;
      }
      const count = countAt(cursor);
      return { line, count, covered: count > 0 };
    });

    const branchResults = [];
    for (const fn of collected.functions.values()) {
      const ranges = [...fn.ranges.values()];
      for (const range of ranges.slice(1)) {
        branchResults.push({
          function: fn.name || '(anonymous)',
          start: range.start,
          end: range.end,
          count: range.count,
          covered: range.count > 0,
        });
      }
    }

    const targetLines = lineResults.length;
    const targetCoveredLines = lineResults.filter((line) => line.covered).length;
    const targetBranches = branchResults.length;
    const targetCoveredBranches = branchResults.filter((branch) => branch.covered).length;
    const targetFunctions = functionResults.length;
    const targetCoveredFunctions = functionResults.filter((fn) => fn.covered).length;

    totalLines += targetLines;
    coveredLines += targetCoveredLines;
    totalBranches += targetBranches;
    coveredBranches += targetCoveredBranches;

    report.targets.push({
      file: target.relative,
      lines: { total: targetLines, covered: targetCoveredLines },
      branches: { total: targetBranches, covered: targetCoveredBranches },
      functions: { total: targetFunctions, covered: targetCoveredFunctions },
      uncovered_lines: lineResults.filter((line) => !line.covered).map((line) => line.line),
      branch_details: branchResults,
      function_details: functionResults,
    });
  }

  report.totals = {
    lines: { total: totalLines, covered: coveredLines },
    branches: { total: totalBranches, covered: coveredBranches },
    functions: { total: totalFunctions, covered: coveredFunctions },
  };
  report.percent = {
    lines: totalLines === 0 ? 0 : (coveredLines / totalLines) * 100,
    branches: totalBranches === 0 ? 100 : (coveredBranches / totalBranches) * 100,
    functions: totalFunctions === 0 ? 0 : (coveredFunctions / totalFunctions) * 100,
  };
  report.branch_metric =
    'V8 block coverage ranges nested below each function top-level range. A branch block is covered when its aggregated count is greater than zero. index.js has zero nested branch ranges; generator.js branch coverage is computed explicitly.';
  return report;
}

function findLineStartOffset(source, line) {
  let currentLine = 1;
  for (let index = 0; index < source.length; index++) {
    if (currentLine === line) {
      return index;
    }
    if (source.charCodeAt(index) === 10) {
      currentLine += 1;
    }
  }
  return source.length;
}

let coverageTemp;
const results = [];
try {
  const env = baseEnv();
  if (coverage) {
    coverageTemp = await mkdtemp(join(tmpdir(), 'fast-uuid-v8-coverage-'));
    env.NODE_V8_COVERAGE = coverageTemp;
  }
  for (const file of testFiles) {
    results.push(await runTestFile(file, env));
  }
} finally {
  // Coverage is collected after all test processes have exited so every raw
  // V8 JSON file, including fixture and worker processes, is available.
}

const passedIds = new Set(results.flatMap((result) => result.passed_ids));
const missingIds = expectedIds.filter((id) => !passedIds.has(id));
assert.deepEqual(
  missingIds,
  [],
  `Required test IDs did not run and pass: ${missingIds.join(', ')}`,
);

if (coverage) {
  const targets = await Promise.all(
    [
      { path: join(root, 'dist', 'index.js'), relative: 'dist/index.js' },
      { path: join(root, 'dist', 'generator.js'), relative: 'dist/generator.js' },
    ].map(async (target) => ({
      ...target,
      source: await readFile(target.path, 'utf8'),
    })),
  );
  const report = await collectCoverage(coverageTemp, targets);
  report.node = process.version;
  report.generated_at = new Date().toISOString();
  report.test_files = results;
  const coverageDir = join(artifactsDir, 'coverage');
  const rawDestination = join(coverageDir, 'raw');
  await rm(rawDestination, { recursive: true, force: true });
  await mkdir(rawDestination, { recursive: true });
  for (const name of (await readdir(coverageTemp)).filter((entry) => entry.endsWith('.json'))) {
    await cp(join(coverageTemp, name), join(rawDestination, name));
  }
  await rm(coverageTemp, { recursive: true, force: true });
  await writeFile(
    join(coverageDir, 'coverage-summary.json'),
    `${JSON.stringify(report, null, 2)}\n`,
  );
  console.log('Coverage:');
  console.log(JSON.stringify({ percent: report.percent, totals: report.totals }, null, 2));
  assert.ok(report.raw_files_with_targets > 0, 'No raw coverage file contained target code.');
  assert.ok(
    report.targets.some((target) => target.file === 'dist/generator.js'),
    'dist/generator.js is missing from the coverage report.',
  );
  assert.equal(report.percent.lines, 100, 'Line coverage must be 100%.');
  assert.equal(report.percent.branches, 100, 'Branch coverage must be 100%.');
  assert.equal(report.percent.functions, 100, 'Function coverage must be 100%.');
}

const testArtifacts = join(artifactsDir, 'test');
await mkdir(testArtifacts, { recursive: true });
await writeFile(
  join(testArtifacts, 'test-summary.json'),
  `${JSON.stringify(
    {
      node: process.version,
      generated_at: new Date().toISOString(),
      passed_ids: [...new Set(results.flatMap((result) => result.passed_ids))].sort(),
      files: results,
    },
    null,
    2,
  )}\n`,
);
console.log('All required tests passed.');
