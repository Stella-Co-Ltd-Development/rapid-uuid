import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { cpus, freemem, hostname, loadavg, release, totalmem } from 'node:os';
import { performance } from 'node:perf_hooks';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const self = fileURLToPath(import.meta.url);
const WARMUP = 200_000;
const ITERATIONS = 500_000;
const SAMPLES = 5;
const PROCESSES = 3;
const SHUFFLE_SEED = 0x6d2b79f5;
const GENERATORS = [
  'candidate',
  'native',
  'previous-byte-lut',
  'uuid',
  'lukeed-secure',
  'uuid-random',
];
const WORKLOADS = ['char', 'json', 'utf8'];
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const STABILITY_LIMIT = 1.25;

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

async function loadGenerator(name) {
  if (name === 'candidate') {
    const api = await import(new URL('../dist/index.js', import.meta.url).href);
    return api.v4;
  }
  if (name === 'native') {
    const { randomUUID } = await import('node:crypto');
    return randomUUID;
  }
  if (name === 'previous-byte-lut') {
    const { previousByteLutUUID } = await import('./fixtures/previous-byte-lut.mjs');
    return previousByteLutUUID;
  }
  if (name === 'uuid') {
    const { v4 } = await import('uuid');
    return v4;
  }
  if (name === 'lukeed-secure') {
    const { v4 } = await import('@lukeed/uuid/secure');
    return v4;
  }
  if (name === 'uuid-random') {
    const module = await import('uuid-random');
    return module.default;
  }
  throw new Error(`Unknown generator: ${name}`);
}

function makeRunner(generate, workload) {
  if (workload === 'char') {
    return (count) => {
      let sum = 0;
      for (let i = 0; i < count; i++) {
        sum += generate().charCodeAt(0);
      }
      return sum;
    };
  }
  if (workload === 'json') {
    return (count) => {
      let sum = 0;
      for (let i = 0; i < count; i++) {
        sum += JSON.stringify({ id: generate() }).charCodeAt(7);
      }
      return sum;
    };
  }
  if (workload === 'utf8') {
    const output = Buffer.alloc(36);
    return (count) => {
      let sum = 0;
      for (let i = 0; i < count; i++) {
        output.write(generate(), 0, 36, 'utf8');
        sum += output[i % 36];
      }
      return sum;
    };
  }
  throw new Error(`Unknown workload: ${workload}`);
}

async function runChild(generatorName, workload) {
  const generate = await loadGenerator(generatorName);
  for (let i = 0; i < 100; i++) {
    const value = generate();
    assert.equal(typeof value, 'string', `${generatorName} returned a non-string`);
    assert.match(value, UUID_V4, `${generatorName} returned an invalid UUID v4: ${value}`);
  }
  const run = makeRunner(generate, workload);
  let checksum = run(WARMUP);
  const samples = [];
  for (let sample = 0; sample < SAMPLES; sample++) {
    const started = performance.now();
    checksum += run(ITERATIONS);
    const elapsedMs = performance.now() - started;
    samples.push((elapsedMs * 1e6) / ITERATIONS);
  }
  process.stdout.write(
    `${JSON.stringify({
      samples_ns_per_op: samples,
      checksum,
      process_median_ns_per_op: median(samples),
    })}\n`,
  );
}

function shuffle(jobs, seed) {
  let state = seed | 0;
  for (let i = jobs.length - 1; i > 0; i--) {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    const j = (state >>> 0) % (i + 1);
    [jobs[i], jobs[j]] = [jobs[j], jobs[i]];
  }
  return state >>> 0;
}

async function sha256File(relativePath) {
  return createHash('sha256')
    .update(await readFile(join(root, relativePath)))
    .digest('hex');
}

async function sha256Files(relativePaths) {
  const hash = createHash('sha256');
  for (const relativePath of [...relativePaths].sort()) {
    hash.update(relativePath);
    hash.update('\0');
    hash.update(await readFile(join(root, relativePath)));
    hash.update('\0');
  }
  return hash.digest('hex');
}

function parseNodeVersion(version) {
  const match = /^v(\d+)\.(\d+)\.(\d+)$/.exec(version);
  assert.ok(match, `Unexpected Node version: ${version}`);
  return { major: Number(match[1]), minor: Number(match[2]), patch: Number(match[3]) };
}

function isReferenceEnvironment() {
  const parsed = parseNodeVersion(process.version);
  const node24Supported = parsed.major === 24 && parsed.minor >= 24;
  return process.platform === 'linux' && process.arch === 'x64' && node24Supported;
}

function readInstalledVersion(moduleName) {
  const packageJsonPath = join(root, 'node_modules', ...moduleName.split('/'), 'package.json');
  const raw = JSON.parse(readFileSync(packageJsonPath, 'utf8'));
  return raw.version;
}

if (process.argv[2] === '--child') {
  await runChild(process.argv[3], process.argv[4]);
} else {
  await runParent();
}

async function runParent() {
  const startedAt = new Date().toISOString();
  const loadStart = loadavg();
  const packageJson = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
  const sourceFiles = ['src/index.ts', 'src/generator.ts'];
  const distFiles = [
    'dist/generator.d.ts',
    'dist/generator.js',
    'dist/index.d.ts',
    'dist/index.js',
  ];
  const sourceHashes = Object.fromEntries(
    await Promise.all(sourceFiles.map(async (file) => [file, await sha256File(file)])),
  );
  const distHashes = Object.fromEntries(
    await Promise.all(distFiles.map(async (file) => [file, await sha256File(file)])),
  );
  const approvedHash = await sha256File('approved/fast-uuid.ts');
  const sourceSha256 = await sha256Files(sourceFiles);
  const distSha256 = await sha256Files(distFiles);
  const lockfileSha256 = await sha256File('package-lock.json');

  const jobs = [];
  for (let processIndex = 0; processIndex < PROCESSES; processIndex++) {
    for (const workload of WORKLOADS) {
      for (const generator of GENERATORS) {
        jobs.push({ generator, workload, process_index: processIndex });
      }
    }
  }
  const finalShuffleState = shuffle(jobs, SHUFFLE_SEED);
  const jobOrder = jobs.map((job, order) => ({
    order,
    generator: job.generator,
    workload: job.workload,
    process_index: job.process_index,
  }));

  const childEnv = { ...process.env };
  delete childEnv.NODE_V8_COVERAGE;
  delete childEnv.NODE_TEST_CONTEXT;

  const records = [];
  const failures = [];
  for (const job of jobOrder) {
    const child = spawnSync(
      process.execPath,
      [self, '--child', job.generator, job.workload, String(job.process_index)],
      {
        cwd: root,
        encoding: 'utf8',
        env: childEnv,
        maxBuffer: 16 * 1024 * 1024,
        timeout: 300_000,
      },
    );
    if (child.error || child.status !== 0) {
      failures.push({
        order: job.order,
        generator: job.generator,
        workload: job.workload,
        process_index: job.process_index,
        status: child.status,
        signal: child.signal,
        error: child.error?.message ?? null,
        stderr: child.stderr,
      });
      continue;
    }
    const parsed = JSON.parse(child.stdout);
    records.push({
      generator: job.generator,
      workload: job.workload,
      process_index: job.process_index,
      samples_ns_per_op: parsed.samples_ns_per_op,
      checksum: parsed.checksum,
      process_median_ns_per_op: parsed.process_median_ns_per_op,
      order: job.order,
    });
    process.stdout.write(
      `${String(job.order + 1)}/${String(jobOrder.length)} ${job.generator} ${job.workload} p${String(job.process_index)}: ${parsed.process_median_ns_per_op.toFixed(1)} ns/op\n`,
    );
  }

  const summary = [];
  for (const generator of GENERATORS) {
    for (const workload of WORKLOADS) {
      const group = records
        .filter((record) => record.generator === generator && record.workload === workload)
        .sort((a, b) => a.process_index - b.process_index);
      const processMedians = group.map((record) => record.process_median_ns_per_op);
      const valid = processMedians.length === PROCESSES;
      const medianNs = valid ? median(processMedians) : 0;
      const allSamples = group.flatMap((record) => record.samples_ns_per_op);
      summary.push({
        generator,
        workload,
        median_ns_per_op: valid ? medianNs : 0,
        process_medians_ns: processMedians,
        min_process_median_ns: valid ? Math.min(...processMedians) : 0,
        max_process_median_ns: valid ? Math.max(...processMedians) : 0,
        spread_ratio: valid ? Math.max(...processMedians) / Math.min(...processMedians) : 0,
        min_sample_ns: valid ? Math.min(...allSamples) : 0,
        max_sample_ns: valid ? Math.max(...allSamples) : 0,
        ops_per_second: valid ? 1e9 / medianNs : 0,
      });
    }
  }

  function summaryValue(generator, workload) {
    const row = summary.find((item) => item.generator === generator && item.workload === workload);
    assert.ok(row, `Missing summary for ${generator} ${workload}`);
    return row.median_ns_per_op;
  }

  const referenceEnvironment = isReferenceEnvironment();
  const environmentStatus = referenceEnvironment ? null : 'NOT_RUN';
  const ratioChecks = [];
  const definitions = [
    {
      name: 'char_speedup_vs_native',
      workload: 'char',
      baseline: 'native',
      kind: 'speedup',
      threshold: 1.2,
    },
    {
      name: 'char_speedup_vs_previous_byte_lut',
      workload: 'char',
      baseline: 'previous-byte-lut',
      kind: 'speedup',
      threshold: 1.2,
    },
    {
      name: 'json_time_ratio_vs_native',
      workload: 'json',
      baseline: 'native',
      kind: 'time_ratio',
      threshold: 1.05,
    },
    {
      name: 'json_time_ratio_vs_previous_byte_lut',
      workload: 'json',
      baseline: 'previous-byte-lut',
      kind: 'time_ratio',
      threshold: 1.05,
    },
    {
      name: 'utf8_time_ratio_vs_native',
      workload: 'utf8',
      baseline: 'native',
      kind: 'time_ratio',
      threshold: 1.05,
    },
    {
      name: 'utf8_time_ratio_vs_previous_byte_lut',
      workload: 'utf8',
      baseline: 'previous-byte-lut',
      kind: 'time_ratio',
      threshold: 1.05,
    },
  ];
  for (const definition of definitions) {
    const candidateNs = summaryValue('candidate', definition.workload);
    const baselineNs = summaryValue(definition.baseline, definition.workload);
    const actual =
      definition.kind === 'speedup' ? baselineNs / candidateNs : candidateNs / baselineNs;
    let status = environmentStatus;
    if (!environmentStatus) {
      const pass =
        definition.kind === 'speedup'
          ? actual >= definition.threshold
          : actual <= definition.threshold;
      status = pass ? 'PASS' : 'FAIL';
    }
    ratioChecks.push({
      name: definition.name,
      status,
      actual,
      threshold: definition.threshold,
      evidence: `candidate ${definition.workload} median ${candidateNs.toFixed(3)} ns/op; ${definition.baseline} median ${baselineNs.toFixed(3)} ns/op; ${definition.kind} = ${definition.kind === 'speedup' ? 'baseline_ns / candidate_ns' : 'candidate_ns / baseline_ns'} = ${actual.toFixed(4)}. ${referenceEnvironment ? 'Reference environment measurement.' : 'Local supplementary measurement; reference environment unavailable.'}`,
    });
  }

  const maxSpread = Math.max(...summary.map((item) => item.spread_ratio));
  const stabilityUnstable = maxSpread > STABILITY_LIMIT;
  const stabilityStatus = stabilityUnstable ? 'BLOCKED' : (environmentStatus ?? 'PASS');
  ratioChecks.push({
    name: 'stability_process_median_max_over_min',
    status: stabilityStatus,
    actual: maxSpread,
    threshold: STABILITY_LIMIT,
    evidence:
      'Maximum of max(process medians) / min(process medians) across all generator and workload groups; 1.25 is an operational stability limit, not a confidence interval.',
  });
  ratioChecks.push({
    name: 'existing_release_regression',
    status: 'NOT_APPLICABLE',
    actual: null,
    threshold: null,
    evidence:
      'Initial library packaging; no previously released version of this package exists to compare against.',
  });

  let acceptanceStatus;
  if (failures.length > 0) {
    acceptanceStatus = 'FAIL';
  } else if (stabilityUnstable) {
    acceptanceStatus = 'BLOCKED';
  } else if (environmentStatus) {
    acceptanceStatus = environmentStatus;
  } else if (ratioChecks.some((check) => check.status === 'FAIL')) {
    acceptanceStatus = 'FAIL';
  } else {
    acceptanceStatus = 'PASS';
  }

  const endedAt = new Date().toISOString();
  const cpuList = cpus();
  const ciEnvironment =
    process.env.GITHUB_ACTIONS === 'true'
      ? {
          provider: 'github-actions',
          workflow: process.env.GITHUB_WORKFLOW ?? null,
          job: process.env.GITHUB_JOB ?? null,
          run_id: process.env.GITHUB_RUN_ID ?? null,
          run_attempt: process.env.GITHUB_RUN_ATTEMPT ?? null,
          sha: process.env.GITHUB_SHA ?? null,
          runner_name: process.env.RUNNER_NAME ?? null,
          runner_environment: process.env.RUNNER_ENVIRONMENT ?? null,
          runner_os: process.env.RUNNER_OS ?? null,
          runner_arch: process.env.RUNNER_ARCH ?? null,
          image_os: process.env.ImageOS ?? null,
          image_version: process.env.ImageVersion ?? null,
        }
      : null;
  const notes = [
    `Candidate imported from built dist/index.js; source_sha256, dist_sha256 and lockfile_sha256 are recorded in artifacts.`,
    referenceEnvironment
      ? `Reference environment for 06 is Linux x64 with a supported Node 24 patch; this run executed on ${process.platform} ${release()} ${process.arch} with Node ${process.version}.`
      : `Reference environment for 06 is Linux x64 with Node 24 supported patch; this run executed on ${process.platform} ${release()} ${process.arch} with Node ${process.version}. Results from a non-reference environment are supplementary and cannot turn G-10 into PASS.`,
    'Each generator and workload ran once per fresh child process, sequentially with no concurrent performance jobs; import, LUT creation, validation and warmup were excluded from timing. Refill and natural GC are included. Forced GC during measurement was not used.',
    'Each sample is elapsed_ms * 1e6 / iterations using performance.now() around the whole iteration loop; the summary uses the median of five samples per process and the median of the three process medians.',
    'The job order was shuffled with the fixed integer seed recorded in config.shuffle_seed; the full order is saved in artifacts.job_order and jobs.json.',
    'Only one complete batch was executed in this run; no second complete batch was run, so the cross-batch pass/fail flip check did not apply.',
    'No previously released version of this package exists; the existing-release regression check is NOT_APPLICABLE.',
    'Optional supplementary comparisons (uuid-random BUFFER_SIZE=65536 and uuid.v4(options) empty-options path) were not measured in this run.',
  ];
  if (failures.length > 0) {
    notes.push(`${String(failures.length)} child job(s) failed; see artifacts.failures.`);
  }
  if (!referenceEnvironment) {
    notes.push(
      'Acceptance checks are NOT_RUN because the specified Linux x64 / Node 24 reference runner is not available in this local environment; computed ratios are retained only as supplementary evidence.',
    );
  }
  if (stabilityUnstable) {
    notes.push(
      'At least one generator/workload group had max/min process median ratio above 1.25; measurement is marked BLOCKED for instability.',
    );
  }

  const report = {
    spec_version: '1.0.0',
    run_id: `${startedAt
      .replaceAll(':', '')
      .replaceAll('-', '')
      .replace(/\.\d{3}Z$/, 'Z')}-${process.platform}-${process.arch}`,
    status: acceptanceStatus,
    environment: {
      node: process.version,
      v8: process.versions.v8,
      openssl: process.versions.openssl,
      os: process.platform,
      arch: process.arch,
      cpu: cpuList[0]?.model ?? 'unknown',
      hostname: hostname(),
      os_release: release(),
      cpu_count: cpuList.length,
      total_memory_bytes: totalmem(),
      free_memory_bytes: freemem(),
      reference_environment_satisfied: referenceEnvironment,
      ci: ciEnvironment,
    },
    config: {
      warmup: WARMUP,
      iterations: ITERATIONS,
      samples: SAMPLES,
      processes: PROCESSES,
      shuffle_seed: SHUFFLE_SEED,
      aggregation: 'median_of_process_medians',
    },
    artifacts: {
      source_sha256: sourceSha256,
      dist_sha256: distSha256,
      lockfile_sha256: lockfileSha256,
      command: 'npm run bench',
      started_at: startedAt,
      ended_at: endedAt,
      node_exec_argv: [...process.execArgv],
      node_options: process.env.NODE_OPTIONS ?? null,
      final_shuffle_state: finalShuffleState,
      job_order: jobOrder,
      jobs_path: 'jobs.json',
      raw_path: 'raw.json',
      source_files: sourceHashes,
      dist_files: distHashes,
      approved_generator_sha256: approvedHash,
      dependencies: {
        uuid: readInstalledVersion('uuid'),
        lukeed_uuid: readInstalledVersion('@lukeed/uuid'),
        uuid_random: readInstalledVersion('uuid-random'),
      },
      package_name: packageJson.name,
      package_version: packageJson.version,
      load_average_start: loadStart,
      load_average_end: loadavg(),
      free_memory_bytes_end: freemem(),
      formulas: {
        ns_per_op: 'elapsed_ms * 1e6 / iterations',
        speedup: 'baseline_ns / candidate_ns',
        time_ratio: 'candidate_ns / baseline_ns',
        spread_ratio: 'max(process_medians_ns) / min(process_medians_ns)',
      },
      workloads: {
        char: 'checksum += generate().charCodeAt(0);',
        json: 'checksum += JSON.stringify({ id: generate() }).charCodeAt(7);',
        utf8: "output.write(generate(), 0, 36, 'utf8'); checksum += output[i % 36];",
      },
      failures,
    },
    records,
    summary,
    acceptance: {
      status: acceptanceStatus,
      checks: ratioChecks,
    },
    notes,
  };

  const runDir = join(root, 'artifacts', 'bench', report.run_id);
  await mkdir(runDir, { recursive: true });
  const raw = {
    run_id: report.run_id,
    shuffle_seed: SHUFFLE_SEED,
    job_order: jobOrder,
    records,
    failures,
  };
  await writeFile(join(runDir, 'raw.json'), `${JSON.stringify(raw, null, 2)}\n`);
  await writeFile(
    join(runDir, 'jobs.json'),
    `${JSON.stringify({ run_id: report.run_id, shuffle_seed: SHUFFLE_SEED, jobs: jobOrder }, null, 2)}\n`,
  );
  await writeFile(join(runDir, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);
  await writeFile(
    join(root, 'artifacts', 'bench', 'latest.json'),
    `${JSON.stringify({ run_id: report.run_id, status: report.status, run_dir: runDir }, null, 2)}\n`,
  );

  process.stdout.write(`\nBenchmark status: ${acceptanceStatus}\n`);
  process.stdout.write(`Artifacts: artifacts/bench/${report.run_id}/\n`);
  process.stdout.write('Summary, ns/op (median of process medians):\n');
  for (const generator of GENERATORS) {
    const values = WORKLOADS.map((workload) =>
      summaryValue(generator, workload).toFixed(1).padStart(7),
    ).join(' ');
    process.stdout.write(`  ${generator.padEnd(18)} ${values}\n`);
  }
  if (failures.length > 0) {
    throw new Error(`${String(failures.length)} benchmark child job(s) failed.`);
  }
}
