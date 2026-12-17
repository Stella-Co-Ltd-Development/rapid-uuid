import { randomFillSync } from 'node:crypto';
import { Buffer } from 'node:buffer';

const POOL_UUIDS = 4096;
const randomBytes = Buffer.alloc(POOL_UUIDS * 16);
let cursor = randomBytes.length;

// Each entry stores two ASCII hexadecimal characters in big-endian order.
const asciiPair = new Uint16Array(256);
for (let i = 0; i < 256; i++) {
  const hex = i.toString(16).padStart(2, '0');
  asciiPair[i] = (hex.charCodeAt(0) << 8) | hex.charCodeAt(1);
}

const output = Buffer.from('00000000-0000-4000-8000-000000000000', 'ascii');
const view = new DataView(output.buffer, output.byteOffset, output.byteLength);

/** Returns a fresh, cryptographically random UUID v4 string. Node.js only. */
export function fastUUID(): string {
  if (cursor === randomBytes.length) {
    randomFillSync(randomBytes);
    cursor = 0;
  }

  const i = cursor;
  cursor += 16;

  // DataView writes big-endian by default; odd byte offsets are supported.
  view.setUint16(0, asciiPair[randomBytes[i]!]!);
  view.setUint16(2, asciiPair[randomBytes[i + 1]!]!);
  view.setUint16(4, asciiPair[randomBytes[i + 2]!]!);
  view.setUint16(6, asciiPair[randomBytes[i + 3]!]!);
  view.setUint16(9, asciiPair[randomBytes[i + 4]!]!);
  view.setUint16(11, asciiPair[randomBytes[i + 5]!]!);
  view.setUint16(14, asciiPair[(randomBytes[i + 6]! & 0x0f) | 0x40]!);
  view.setUint16(16, asciiPair[randomBytes[i + 7]!]!);
  view.setUint16(19, asciiPair[(randomBytes[i + 8]! & 0x3f) | 0x80]!);
  view.setUint16(21, asciiPair[randomBytes[i + 9]!]!);
  view.setUint16(24, asciiPair[randomBytes[i + 10]!]!);
  view.setUint16(26, asciiPair[randomBytes[i + 11]!]!);
  view.setUint16(28, asciiPair[randomBytes[i + 12]!]!);
  view.setUint16(30, asciiPair[randomBytes[i + 13]!]!);
  view.setUint16(32, asciiPair[randomBytes[i + 14]!]!);
  view.setUint16(34, asciiPair[randomBytes[i + 15]!]!);

  // All output bytes are ASCII. This creates a string independent of output.
  return output.toString('latin1');
}
