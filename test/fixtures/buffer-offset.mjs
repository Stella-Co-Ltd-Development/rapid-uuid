import { Buffer } from 'node:buffer';
import { installRandomFill } from './install-rng.mjs';
import { referenceUUID } from './reference.mjs';

const template = '00000000-0000-4000-8000-000000000000';
const knownInput = Buffer.from('00112233445566778899aabbccddeeff', 'hex');
const backing = Buffer.alloc(128, 0xa5);
const offset = 24;
const view = backing.subarray(offset, offset + 36);
const originalFrom = Buffer.from;
let templateUses = 0;
let fills = 0;

const restoreRng = installRandomFill((buffer) => {
  fills += 1;
  buffer.fill(0);
  knownInput.copy(buffer, 0);
  return buffer;
});

Buffer.from = function (...args) {
  if (args.length === 2 && args[0] === template && args[1] === 'ascii') {
    templateUses += 1;
    originalFrom(template, 'ascii').copy(view);
    return view;
  }
  return Reflect.apply(originalFrom, Buffer, args);
};

let output;
try {
  const { fastUUID } = await import('../../dist/index.js');
  const delegation = Buffer.from('delegation-check', 'utf8').toString('utf8');
  const uuid = fastUUID();
  output = {
    templateUses,
    fills,
    delegation,
    uuid,
    expected: referenceUUID(knownInput),
    byteOffset: view.byteOffset,
    relativeOffset: view.byteOffset - backing.byteOffset,
    byteLength: view.byteLength,
    guardBeforeIntact: backing.subarray(0, offset).every((byte) => byte === 0xa5),
    guardAfterIntact: backing.subarray(offset + 36).every((byte) => byte === 0xa5),
    backingLength: backing.length,
  };
} finally {
  Buffer.from = originalFrom;
  restoreRng();
}

process.stdout.write(JSON.stringify(output));
