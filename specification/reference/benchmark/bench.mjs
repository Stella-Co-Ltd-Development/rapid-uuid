import { randomUUID } from 'node:crypto';
import { Buffer } from 'node:buffer';
import { performance } from 'node:perf_hooks';
import { spawnSync } from 'node:child_process';
import { cpus } from 'node:os';
import { readFileSync, writeFileSync } from 'node:fs';

const WARMUP = Number(process.env.UUID_BENCH_WARMUP || 200000);
const ITERATIONS = Number(process.env.UUID_BENCH_ITERATIONS || 500000);
const SAMPLES = Number(process.env.UUID_BENCH_SAMPLES || 5);
const PROCESSES = Number(process.env.UUID_BENCH_PROCESSES || 3);
const names = ['native', 'uuid', 'lukeed-secure', 'uuid-random', 'baseline-lut', 'fast-ascii', 'uuid-random-64k', 'uuid-options'];
const modes = ['char', 'json', 'utf8'];
const median = values => {
  const sorted = [...values].sort((a,b) => a-b);
  const i = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[i] : (sorted[i-1] + sorted[i]) / 2;
};

async function loadGenerator(name) {
  if (name === 'native') return randomUUID;
  if (name === 'baseline-lut') return (await import('./baseline-uuid.ts')).baselineUUID;
  if (name === 'fast-ascii') return (await import('./fast-uuid.ts')).fastUUID;
  if (name === 'uuid') return (await import('uuid')).v4;
  if (name === 'lukeed-secure') return (await import('@lukeed/uuid/secure')).v4;
  if (name === 'uuid-random' || name === 'uuid-random-64k') {
    const generate = (await import('uuid-random')).default;
    if (name === 'uuid-random-64k') {
      generate.BUFFER_SIZE = 65536;
      generate.clearBuffer();
    }
    return generate;
  }
  if (name === 'uuid-options') {
    const { v4 } = await import('uuid');
    const options = {};
    return () => v4(options);
  }
  throw new Error('Unknown generator: ' + name);
}

if (process.argv[2] === '--child') {
  const name = process.argv[3];
  const mode = process.argv[4];
  const generate = await loadGenerator(name);
  const pattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
  for (let i = 0; i < 100; i++) {
    if (!pattern.test(generate())) throw new Error('Invalid UUID from ' + name);
  }
  const output = Buffer.alloc(36);
  let run;
  if (mode === 'char') {
    run = n => {let sum=0; for(let i=0;i<n;i++) sum+=generate().charCodeAt(0); return sum;};
  } else if (mode === 'json') {
    run = n => {let sum=0; for(let i=0;i<n;i++) sum+=JSON.stringify({id:generate()}).charCodeAt(7); return sum;};
  } else if (mode === 'utf8') {
    run = n => {let sum=0; for(let i=0;i<n;i++) {output.write(generate(),0,36,'utf8');sum+=output[i%36];} return sum;};
  } else throw new Error('Unknown mode: ' + mode);

  global.gc?.();
  let checksum = run(WARMUP);
  const samplesNs = [];
  for (let i = 0; i < SAMPLES; i++) {
    const start = performance.now();
    checksum += run(ITERATIONS);
    samplesNs.push((performance.now() - start) * 1e6 / ITERATIONS);
  }
  console.log(JSON.stringify({name,mode,checksum,samplesNs,medianNs:median(samplesNs)}));
} else {
  const raw = [];
  // Fixed seeded shuffle makes execution order reproducible without grouping a
  // particular library consistently at the start or end of the full run.
  let seed = 0x6d2b79f5;
  const jobs = [];
  for(let repeat=0;repeat<PROCESSES;repeat++) for(const mode of modes) for(const name of names) jobs.push({repeat,mode,name});
  for(let i=jobs.length-1;i>0;i--) {
    seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
    const j = (seed >>> 0) % (i+1);
    [jobs[i],jobs[j]] = [jobs[j],jobs[i]];
  }
  for (let i=0;i<jobs.length;i++) {
    const job=jobs[i];
    const child=spawnSync(process.execPath,['--expose-gc',import.meta.filename,'--child',job.name,job.mode],{encoding:'utf8',env:process.env});
    if(child.status!==0) throw new Error(child.stderr || child.stdout);
    const result={repeat:job.repeat,...JSON.parse(child.stdout)};
    raw.push(result);
    console.log(`${i+1}/${jobs.length} ${job.name} ${job.mode}: ${result.medianNs.toFixed(1)} ns/op`);
  }
  const summary = [];
  for(const name of names) for(const mode of modes) {
    const group=raw.filter(row=>row.name===name && row.mode===mode);
    const processMedians=group.map(row=>row.medianNs);
    const medianNs=median(processMedians);
    const samples=group.flatMap(row=>row.samplesNs);
    summary.push({name,mode,medianNs,opsPerSecond:1e9/medianNs,processMedians,minProcessMedianNs:Math.min(...processMedians),maxProcessMedianNs:Math.max(...processMedians),minSampleNs:Math.min(...samples),maxSampleNs:Math.max(...samples)});
  }
  const packageJSON=JSON.parse(readFileSync(new URL('./package.json',import.meta.url),'utf8'));
  const result={environment:{node:process.version,v8:process.versions.v8,openssl:process.versions.openssl,platform:process.platform,arch:process.arch,cpu:cpus()[0].model},versions:packageJSON.dependencies,config:{warmup:WARMUP,iterations:ITERATIONS,samples:SAMPLES,processes:PROCESSES,summary:'Median of per-process sample medians; smaller ns/op is faster. Each process contains only one generator and one workload. Setup and warmup excluded; refill and natural GC included.'},workloads:{char:'generate().charCodeAt(0)',json:'JSON.stringify({ id: generate() }).charCodeAt(7)',utf8:'output.write(generate(), 0, 36, "utf8"); checksum += output[i % 36]'},summary,raw};
  const destination = new URL('./results.json',import.meta.url);
  writeFileSync(destination,JSON.stringify(result,null,2)+'\n');
  console.log('\nSummary, ns/op:');
  console.table(names.map(name=>({name,...Object.fromEntries(modes.map(mode=>[mode,Number(summary.find(r=>r.name===name && r.mode===mode).medianNs.toFixed(1))]))})));
  console.log('Saved results.json');
}
