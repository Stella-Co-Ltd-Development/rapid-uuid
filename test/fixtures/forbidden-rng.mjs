import crypto from 'node:crypto';
import { syncBuiltinESMExports } from 'node:module';
import { installRandomFill } from './install-rng.mjs';
import { fillBlockBytes, fillPattern } from './patterns.mjs';
import { referenceUUID } from './reference.mjs';

const forbidden = {};
const restores = [];
const patched = [];

function patch(target, key, category, name) {
  const hadOwn = Object.hasOwn(target, key);
  const descriptor = hadOwn ? Object.getOwnPropertyDescriptor(target, key) : undefined;
  if (descriptor?.configurable === false) {
    return;
  }
  const replacement = function forbiddenCall() {
    forbidden[category] = (forbidden[category] ?? 0) + 1;
    throw new Error(`Forbidden ${category} fallback: ${name}`);
  };
  Object.defineProperty(target, key, {
    configurable: true,
    enumerable: descriptor?.enumerable ?? true,
    writable: true,
    value: replacement,
  });
  restores.push(() => {
    if (hadOwn && descriptor) {
      Object.defineProperty(target, key, descriptor);
    } else {
      Reflect.deleteProperty(target, key);
    }
  });
  patched.push(name);
}

patch(Math, 'random', 'prng', 'Math.random');
patch(Date, 'now', 'time', 'Date.now');
patch(Date.prototype, 'getTime', 'time', 'Date.prototype.getTime');
patch(Date.prototype, 'valueOf', 'time', 'Date.prototype.valueOf');
patch(performance, 'now', 'time', 'performance.now');
const originalHrtime = process.hrtime;
const hrtimeProxy = function forbiddenHrtime() {
  forbidden.time = (forbidden.time ?? 0) + 1;
  throw new Error('Forbidden time fallback: process.hrtime');
};
hrtimeProxy.bigint = function forbiddenHrtimeBigInt() {
  forbidden.time = (forbidden.time ?? 0) + 1;
  throw new Error('Forbidden time fallback: process.hrtime.bigint');
};
process.hrtime = hrtimeProxy;
restores.push(() => {
  process.hrtime = originalHrtime;
});
patched.push('process.hrtime', 'process.hrtime.bigint');

for (const key of ['randomUUID', 'randomBytes', 'randomInt', 'pseudoRandomBytes']) {
  if (typeof crypto[key] === 'function') {
    patch(crypto, key, 'crypto-fallback', `crypto.${key}`);
  }
}
if (crypto.webcrypto && typeof crypto.webcrypto.getRandomValues === 'function') {
  patch(
    Object.getPrototypeOf(crypto.webcrypto),
    'getRandomValues',
    'crypto-fallback',
    'crypto.webcrypto.getRandomValues',
  );
}
syncBuiltinESMExports();

const sentinel = new Error('forbidden-rng-sentinel');
let fillCalls = 0;
const fillLengths = [];
const restoreRng = installRandomFill((buffer) => {
  fillCalls += 1;
  fillLengths.push(buffer.length);
  if (fillCalls <= 2) {
    buffer.set(fillPattern(fillCalls));
    return buffer;
  }
  fillPattern(77).subarray(0, 1024).copy(buffer, 0);
  throw sentinel;
});

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
let windowError = null;
let generated = 0;
let firstUuid = null;
let postRefillUuid = null;
let sentinelSame = false;
let failedReturned = false;

try {
  const { fastUUID } = await import('../../dist/index.js');
  for (let n = 1; n <= 8192; n++) {
    const actual = fastUUID();
    if (!UUID_V4.test(actual)) {
      throw new Error(`Invalid UUID at ${String(n)}: ${actual}`);
    }
    const fillIndex = Math.ceil(n / 4096);
    const expected = referenceUUID(fillBlockBytes(fillIndex, (n - 1) % 4096));
    if (actual !== expected) {
      throw new Error(`Deterministic UUID mismatch at ${String(n)}`);
    }
    if (n === 1) {
      firstUuid = actual;
    }
    if (n === 4097) {
      postRefillUuid = actual;
    }
    generated += 1;
  }
  let caught;
  let returned;
  try {
    returned = fastUUID();
  } catch (error) {
    caught = error;
  }
  sentinelSame = caught === sentinel;
  failedReturned = returned !== undefined;
  if (!sentinelSame) {
    throw new Error('The original RNG error was not propagated');
  }
  if (failedReturned) {
    throw new Error('A UUID was returned when the RNG failed');
  }
} catch (error) {
  windowError = error instanceof Error ? error.message : String(error);
} finally {
  for (const restore of restores.reverse()) {
    restore();
  }
  restoreRng();
  syncBuiltinESMExports();
}

const output = {
  windowError,
  generated,
  fillCalls,
  fillLengths,
  firstUuid,
  postRefillUuid,
  sentinelSame,
  failedReturned,
  forbidden,
  patched,
  expectedFirst: referenceUUID(fillBlockBytes(1, 0)),
  expectedPostRefill: referenceUUID(fillBlockBytes(2, 0)),
};

process.stdout.write(JSON.stringify(output));
