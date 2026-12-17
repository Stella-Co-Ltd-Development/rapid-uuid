import { Buffer } from 'node:buffer';
import { installRandomFill } from './install-rng.mjs';
import { POOL_BYTES, t04Input, t05Flip } from './patterns.mjs';

const mode = process.argv[2];
let calls = 0;
const lengths = [];
let inputPool;
let count;

if (mode === 'known') {
  const hexInputs = (process.argv[3] ?? '').split(',').filter(Boolean);
  count = hexInputs.length;
  inputPool = Buffer.alloc(POOL_BYTES);
  hexInputs.forEach((hex, index) => {
    Buffer.from(hex, 'hex').copy(inputPool, index * 16);
  });
} else if (mode === 'all-bytes') {
  count = 4096;
  inputPool = Buffer.alloc(POOL_BYTES);
  for (let index = 0; index < 4096; index++) {
    t04Input(index).copy(inputPool, index * 16);
  }
} else if (mode === 'bits') {
  count = 128;
  inputPool = Buffer.alloc(POOL_BYTES);
  for (let index = 0; index < 128; index++) {
    t05Flip(index).copy(inputPool, index * 16);
  }
} else {
  throw new Error(`Unknown vector mode: ${String(mode)}`);
}

const restoreRng = installRandomFill((buffer) => {
  calls += 1;
  lengths.push(buffer.length);
  if (calls === 1) {
    buffer.set(inputPool);
  } else {
    buffer.fill(0);
  }
  return buffer;
});

let output;
try {
  const { fastUUID } = await import('../../dist/index.js');
  const uuids = [];
  for (let index = 0; index < count; index++) {
    uuids.push(fastUUID());
  }
  output = { uuids, calls, lengths };
} finally {
  restoreRng();
}

process.stdout.write(JSON.stringify(output));
