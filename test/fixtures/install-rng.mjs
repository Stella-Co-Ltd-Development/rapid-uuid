import crypto from 'node:crypto';
import { syncBuiltinESMExports } from 'node:module';

export function installRandomFill(mock) {
  const original = crypto.randomFillSync;
  crypto.randomFillSync = (...args) => mock(...args);
  syncBuiltinESMExports();
  return () => {
    crypto.randomFillSync = original;
    syncBuiltinESMExports();
  };
}
