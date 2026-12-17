import { Buffer } from 'node:buffer';

export const POOL_BYTES = 4096 * 16;

export function fillBlockBytes(fillIndex, blockIndex) {
  const block = Buffer.alloc(16);
  for (let j = 0; j < 16; j++) {
    block[j] = (fillIndex * 37 + blockIndex * 13 + j * 5 + 3) & 0xff;
  }
  return block;
}

export function fillPattern(fillIndex, length = POOL_BYTES) {
  if (length !== POOL_BYTES) {
    throw new Error(`Unexpected pool length: ${String(length)}`);
  }
  const buffer = Buffer.alloc(POOL_BYTES);
  for (let block = 0; block < 4096; block++) {
    fillBlockBytes(fillIndex, block).copy(buffer, block * 16);
  }
  return buffer;
}

export function t04Input(blockIndex) {
  const position = Math.floor(blockIndex / 256);
  const value = blockIndex % 256;
  const block = Buffer.alloc(16);
  for (let j = 0; j < 16; j++) {
    block[j] = (0x40 + j * 7) & 0xff;
  }
  block[position] = value;
  return block;
}

export function t05Base() {
  return Buffer.from('000102030405060708090a0b0c0d0e0f', 'hex');
}

export function t05Flip(bitIndex) {
  const block = t05Base();
  block[Math.floor(bitIndex / 8)] ^= 1 << bitIndex % 8;
  return block;
}

export function t05IsFixedBit(bitIndex) {
  const byteIndex = Math.floor(bitIndex / 8);
  const bit = bitIndex % 8;
  return (byteIndex === 6 && bit >= 4) || (byteIndex === 8 && bit >= 6);
}
