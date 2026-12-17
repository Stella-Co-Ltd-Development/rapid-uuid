import childProcess from 'node:child_process';
import dgram from 'node:dgram';
import dns from 'node:dns';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import { syncBuiltinESMExports } from 'node:module';
import workerThreads from 'node:worker_threads';
import { installRandomFill } from './install-rng.mjs';
import { fillPattern } from './patterns.mjs';

const violations = {};
const restores = [];

function recordAndThrow(category, name) {
  violations[category] = (violations[category] ?? 0) + 1;
  throw new Error(`Forbidden ${category} call: ${name}`);
}

function patch(target, key, replacement) {
  const hadOwn = Object.prototype.hasOwnProperty.call(target, key);
  const original = target[key];
  target[key] = replacement;
  restores.push(() => {
    if (hadOwn) {
      target[key] = original;
    } else {
      delete target[key];
    }
  });
}

function patchThrow(target, key, category, name) {
  patch(target, key, function forbiddenCall() {
    recordAndThrow(category, name);
  });
}

function snapshotObject(object) {
  const entries = [];
  for (const key of Reflect.ownKeys(object)) {
    const descriptor = Object.getOwnPropertyDescriptor(object, key);
    entries.push([key, descriptor]);
  }
  return entries;
}

function sameSnapshot(before, after) {
  if (before.length !== after.length) {
    return false;
  }
  for (let index = 0; index < before.length; index++) {
    const [beforeKey, beforeDescriptor] = before[index];
    const [afterKey, afterDescriptor] = after[index];
    if (beforeKey !== afterKey || !beforeDescriptor || !afterDescriptor) {
      return false;
    }
    if (
      beforeDescriptor.configurable !== afterDescriptor.configurable ||
      beforeDescriptor.enumerable !== afterDescriptor.enumerable ||
      beforeDescriptor.writable !== afterDescriptor.writable ||
      beforeDescriptor.get !== afterDescriptor.get ||
      beforeDescriptor.set !== afterDescriptor.set ||
      !Object.is(beforeDescriptor.value, afterDescriptor.value)
    ) {
      return false;
    }
  }
  return true;
}

const smallPattern = fillPattern(1);
let fillCalls = 0;
const restoreRng = installRandomFill((buffer) => {
  fillCalls += 1;
  buffer.set(smallPattern);
  return buffer;
});

let stdoutWrites = 0;
let stderrWrites = 0;
const originalStdoutWrite = process.stdout.write;
const originalStderrWrite = process.stderr.write;
process.stdout.write = function spiedStdoutWrite() {
  stdoutWrites += 1;
  return true;
};
process.stderr.write = function spiedStderrWrite() {
  stderrWrites += 1;
  return true;
};
restores.push(() => {
  process.stdout.write = originalStdoutWrite;
  process.stderr.write = originalStderrWrite;
});

for (const key of ['setTimeout', 'setInterval', 'setImmediate']) {
  patchThrow(globalThis, key, 'timer', key);
}
for (const key of ['log', 'info', 'warn', 'error', 'debug', 'trace', 'dir', 'table']) {
  patchThrow(console, key, 'console', key);
}
patchThrow(globalThis, 'fetch', 'network', 'fetch');
patchThrow(Math, 'random', 'random', 'Math.random');

const networkPatches = [
  [net, 'connect'],
  [net, 'createConnection'],
  [http, 'request'],
  [http, 'get'],
  [https, 'request'],
  [https, 'get'],
  [dgram, 'createSocket'],
  [dns, 'lookup'],
  [childProcess, 'spawn'],
  [childProcess, 'spawnSync'],
  [childProcess, 'exec'],
  [childProcess, 'execSync'],
  [childProcess, 'execFile'],
  [childProcess, 'execFileSync'],
  [childProcess, 'fork'],
];
for (const [target, key] of networkPatches) {
  patchThrow(target, key, 'network-or-process', key);
}
patchThrow(workerThreads, 'Worker', 'worker', 'Worker');

const fsWritePatches = [
  [fs, 'writeFileSync'],
  [fs, 'appendFileSync'],
  [fs, 'createWriteStream'],
  [fs, 'writeSync'],
  [fs, 'write'],
  [fs, 'truncateSync'],
  [fs, 'renameSync'],
  [fs, 'copyFileSync'],
  [fs, 'mkdirSync'],
  [fs, 'rmSync'],
  [fs, 'unlinkSync'],
  [fs, 'writeFile'],
  [fs, 'appendFile'],
  [fsp, 'writeFile'],
  [fsp, 'appendFile'],
  [fsp, 'mkdir'],
  [fsp, 'rm'],
  [fsp, 'unlink'],
  [fsp, 'rename'],
  [fsp, 'copyFile'],
];
for (const [target, key] of fsWritePatches) {
  patchThrow(target, key, 'file-io', key);
}

syncBuiltinESMExports();

const globalsBefore = snapshotObject(globalThis);
const prototypes = [
  ['Object.prototype', Object.prototype],
  ['Array.prototype', Array.prototype],
  ['Function.prototype', Function.prototype],
  ['Buffer.prototype', Buffer.prototype],
  ['Uint16Array.prototype', Uint16Array.prototype],
  ['Uint8Array.prototype', Uint8Array.prototype],
  ['DataView.prototype', DataView.prototype],
];
const prototypesBefore = prototypes.map(([name, object]) => [name, snapshotObject(object)]);
const envBefore = JSON.stringify(
  Object.entries(process.env).sort(([a], [b]) => a.localeCompare(b)),
);

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
let windowError = null;
let generated = 0;
try {
  const { fastUUID } = await import('../../dist/index.js');
  for (let index = 0; index < 4097; index++) {
    const id = fastUUID();
    if (!UUID_V4.test(id)) {
      throw new Error(`Unexpected UUID during side-effect check: ${id}`);
    }
    generated += 1;
  }
} catch (error) {
  windowError = error instanceof Error ? error.message : String(error);
}

const globalsUnchanged = sameSnapshot(globalsBefore, snapshotObject(globalThis));
const prototypesUnchanged = prototypesBefore.every(([name, before]) => {
  const target = prototypes.find((entry) => entry[0] === name)?.[1];
  return Boolean(target) && sameSnapshot(before, snapshotObject(target));
});
const envUnchanged =
  envBefore === JSON.stringify(Object.entries(process.env).sort(([a], [b]) => a.localeCompare(b)));

for (const restore of restores.reverse()) {
  restore();
}
restoreRng();
syncBuiltinESMExports();

const output = {
  windowError,
  generated,
  fillCalls,
  stdoutWrites,
  stderrWrites,
  violations,
  globalsUnchanged,
  prototypesUnchanged,
  envUnchanged,
  spied: {
    timers: 3,
    consoleMethods: 8,
    network: networkPatches.length,
    workerConstructor: 1,
    fileWrites: fsWritePatches.length,
    stdout: 1,
    stderr: 1,
    mathRandom: 1,
  },
};

process.stdout.write(JSON.stringify(output));
