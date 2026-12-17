import { Buffer } from 'node:buffer';
import { randomFillSync } from 'node:crypto';

// Bench-only fixture copied from reference/benchmark/baseline-uuid.ts.
// It represents the previous string-concatenation LUT proposal.
const bytes = Buffer.alloc(4096 * 16);
let cursor = bytes.length;
const hex = Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, '0'));

export function previousByteLutUUID() {
  if (cursor === bytes.length) {
    randomFillSync(bytes);
    cursor = 0;
  }
  const i = cursor;
  cursor += 16;
  return (
    hex[bytes[i]] +
    hex[bytes[i + 1]] +
    hex[bytes[i + 2]] +
    hex[bytes[i + 3]] +
    '-' +
    hex[bytes[i + 4]] +
    hex[bytes[i + 5]] +
    '-' +
    hex[(bytes[i + 6] & 0x0f) | 0x40] +
    hex[bytes[i + 7]] +
    '-' +
    hex[(bytes[i + 8] & 0x3f) | 0x80] +
    hex[bytes[i + 9]] +
    '-' +
    hex[bytes[i + 10]] +
    hex[bytes[i + 11]] +
    hex[bytes[i + 12]] +
    hex[bytes[i + 13]] +
    hex[bytes[i + 14]] +
    hex[bytes[i + 15]]
  );
}
