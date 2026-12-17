import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { syncBuiltinESMExports } from 'node:module';
import { validate, version } from 'uuid';

const realFill = crypto.randomFillSync;
const samples=[];
let fills=0;
try {
  crypto.randomFillSync = buffer => {
    const block=fills++;
    for(let i=0;i<buffer.length;i++) buffer[i]=(i*29+block*17)&255;
    return buffer;
  };
  syncBuiltinESMExports();
  const { fastUUID } = await import('./fast-uuid.ts?fixtures');
  for(let n=0;n<10000;n++) {
    const block=Math.floor(n/4096);
    const offset=(n%4096)*16;
    const expected=Buffer.from(Array.from({length:16},(_,j)=>((offset+j)*29+block*17)&255));
    expected[6]=(expected[6]&15)|64;
    expected[8]=(expected[8]&63)|128;
    const h=expected.toString('hex');
    const canonical=`${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20)}`;
    const actual=fastUUID();
    assert.equal(actual,canonical);
    if(n%4096===0) samples.push({actual,canonical});
  }
  assert.equal(fills,3);
  for(const {actual,canonical} of samples) assert.equal(actual,canonical);

  // A failed refill must not issue bytes from the exhausted pool.
  let attempts=0;
  crypto.randomFillSync=buffer=>{
    attempts++;
    if(attempts===2) throw new Error('simulated random source failure');
    buffer.fill(attempts===1 ? 0 : 255);
    return buffer;
  };
  syncBuiltinESMExports();
  const retry=(await import('./fast-uuid.ts?retry')).fastUUID;
  for(let i=0;i<4096;i++) assert.equal(retry(),'00000000-0000-4000-8000-000000000000');
  assert.throws(()=>retry(),/simulated random source failure/);
  assert.equal(retry(),'ffffffff-ffff-4fff-bfff-ffffffffffff');
  assert.equal(attempts,3);
} finally {
  crypto.randomFillSync=realFill;
  syncBuiltinESMExports();
}

// A smoke check, not a proof of randomness or of the absence of collisions.
const { fastUUID }=await import('./fast-uuid.ts?real');
const retained=[];
for(let i=0;i<20000;i++) {
  const id=fastUUID();
  assert.ok(validate(id));
  assert.equal(version(id),4);
  retained.push(id);
}
assert.equal(new Set(retained).size,retained.length);
console.log('Verified deterministic byte mapping, v4/variant bits, two refill boundaries, retained strings, refill failure/retry, and 20,000 real UUIDs.');
