import { Buffer } from 'node:buffer';

export function referenceUUID(input, offset = 0) {
  const bytes = Buffer.from(input.subarray(offset, offset + 16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function decodeUUID(uuid) {
  return Buffer.from(uuid.replaceAll('-', ''), 'hex');
}
