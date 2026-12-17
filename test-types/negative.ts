import type { Buffer } from 'node:buffer';
import { fastUUID } from '@replace-me/fast-uuid';

const valid: string = fastUUID();

export function rejectsArgument(): void {
  // @ts-expect-error T-15: fastUUID accepts no arguments.
  fastUUID({});
}

// @ts-expect-error T-15: fastUUID returns a string, not a Promise.
const pending: Promise<string> = fastUUID();

// @ts-expect-error T-15: fastUUID returns a string, not a Buffer.
const buffer: Buffer = fastUUID();

// @ts-expect-error T-15: the package has no default export.
import defaultUUID from '@replace-me/fast-uuid';

// @ts-expect-error T-15: the package has no v4 named export.
import { v4 } from '@replace-me/fast-uuid';

// @ts-expect-error T-15: the package has no generator subpath export.
import { fastUUID as subpathUUID } from '@replace-me/fast-uuid/generator';

export { valid, pending, buffer, defaultUUID, v4, subpathUUID };
