import type { Buffer } from 'node:buffer';
import { v4 } from '@xxvw/rapid-uuid';

const valid: string = v4();

export function rejectsArgument(): void {
  // @ts-expect-error T-15: v4 accepts no arguments.
  v4({});
}

// @ts-expect-error T-15: v4 returns a string, not a Promise.
const pending: Promise<string> = v4();

// @ts-expect-error T-15: v4 returns a string, not a Buffer.
const buffer: Buffer = v4();

// @ts-expect-error T-15: the package has no default export.
import defaultUUID from '@xxvw/rapid-uuid';

// @ts-expect-error T-15: the package has no fastUUID named export.
import { fastUUID } from '@xxvw/rapid-uuid';

// @ts-expect-error T-15: the package has no generator subpath export.
import { v4 as subpathUUID } from '@xxvw/rapid-uuid/generator';

export { valid, pending, buffer, defaultUUID, fastUUID, subpathUUID };
