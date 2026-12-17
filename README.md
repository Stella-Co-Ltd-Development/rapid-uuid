# @xxvw/rapid-uuid

[![npm version](https://img.shields.io/npm/v/@xxvw/rapid-uuid.svg)](https://www.npmjs.com/package/@xxvw/rapid-uuid)
[![npm monthly downloads](https://img.shields.io/npm/dm/@xxvw/rapid-uuid.svg?label=monthly%20downloads)](https://www.npmjs.com/package/@xxvw/rapid-uuid)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

A fast, zero-dependency Node.js library for generating UUID v4 strings synchronously. It uses a 65,536-byte CSPRNG pool (4,096 UUIDs), a 256-entry numeric lookup table, a 36-byte ASCII work buffer, and `DataView` writes directly into that buffer.

## Installation

```sh
npm install @xxvw/rapid-uuid
```

Other package managers work as well:

```sh
pnpm add @xxvw/rapid-uuid
yarn add @xxvw/rapid-uuid
```

## Requirements

- Node.js: `^22.24.0 || ^24.24.0 || ^26.15.0`
- Module format: ESM only; ships compiled JavaScript and TypeScript declarations (`.d.ts`)
- TypeScript: 5.9.3 or later when consuming types
- Runtime dependencies: none (uses only `node:crypto` and `node:buffer`)
- Out of scope: browsers, Bun, Deno, CommonJS-only builds

## Usage

```ts
import { v4 } from '@xxvw/rapid-uuid';

const id: string = v4(); // e.g. "f47ac10b-58cc-4372-a567-0e02b2c3d479"
```

The only public API is the named root export `v4(): string`. It is synchronous and takes no arguments or options. There is no default export, no `fastUUID` alias, and no subpath export.

On success, it returns a lowercase ASCII 36-character string in `8-4-4-4-12` form with version `4` and variant `8`, `9`, `a`, or `b`. It preserves the 122 random input bits outside the version and variant fields. If all 128 random input bits are zero, it still returns `00000000-0000-4000-8000-000000000000`.

## Randomness, refill, and errors

The only random source is `node:crypto.randomFillSync`. Importing the module does not read randomness. The first call and every later refill synchronously read 65,536 bytes (4,096 UUIDs). There is no background refill or asynchronous API. Calls that trigger a refill can take longer than calls served from the existing pool.

If `randomFillSync` throws, the same exception object is propagated synchronously and no UUID is returned. Any partially updated region from a failed refill is discarded and the entire pool is refilled on the next call. There is no fallback to `Math.random`, time, counters, or a custom PRNG.

## Safety and limitations

- Each call consumes an unused 16-byte span from the current refill generation. Generated UUIDs are not reused.
- UUID v4 is a probabilistic identifier. This library does not guarantee that distinct calls can never produce the same string, and does not claim that its output is suitable for cryptographic keys or authentication tokens.
- Snapshot, checkpoint, and VM clone restore of a process and its pool/cursor state are unsupported. Restoring a copied pool can hand out the same unused span twice.
- Normal `worker_threads` workers have independent module state. No API exposes or transfers the internal buffer to a worker or shared memory.
- The library does not protect against an attacker who can read process memory, does not zero used random bytes, and is not FIPS certified.

## Performance

`npm run bench` measures the built `dist/index.js` `v4` export and the same baseline set in separate fresh Node processes. On Linux x64 with a supported Node.js 24 patch, the report records whether the reference performance acceptance criteria pass. On other environments, measurements are saved with the reference acceptance status recorded as `NOT_RUN` (or `BLOCKED` when unstable).

Simple comparison with existing UUID generators (lower is better, ns/op):

| Package / API                      | Runtime dependencies | Random source                         | `char` | `json` | `utf8` |
| ---------------------------------- | -------------------- | ------------------------------------- | -----: | -----: | -----: |
| `@xxvw/rapid-uuid@0.1.1` `v4()`    | 0                    | Buffered `node:crypto.randomFillSync` |   53.9 |  156.2 |   84.1 |
| Node.js `node:crypto.randomUUID()` | Built-in             | Node.js CSPRNG                        |  196.8 |  289.9 |  259.5 |
| `uuid@14.0.3` `v4()`               | 0                    | Node.js CSPRNG                        |  224.4 |  319.8 |  288.7 |
| `@lukeed/uuid@2.0.1/secure` `v4()` | 1 (`@lukeed/csprng`) | Buffered CSPRNG                       |  207.3 |  298.3 |  261.9 |
| `uuid-random@1.3.2`                | 0                    | Buffered `node:crypto.randomBytes`    |  223.8 |  323.0 |  291.2 |

The `@xxvw/rapid-uuid` figures were measured from the v0.1.0 build. Version 0.1.1 ships the same generator implementation and benchmark setup.

Measured with the built `dist/index.js` on 2026-12-17 in the Linux x64 reference environment (GitHub Actions `ubuntu-24.04`, Intel Xeon 6975P-C), Node.js 24.24.0. Each value is the median of three fresh-process medians, with 200,000 warm-up iterations and 5 samples of 500,000 operations per process. The workloads are separate: `char` reads the first code unit, `json` serializes `{ id }`, and `utf8` writes into a preallocated 36-byte buffer. The reference acceptance report recorded `PASS` on GitHub Actions run `50002119871`. Run `npm run bench` to record the report and raw data under `artifacts/bench/<run-id>/`.

Run the benchmark locally:

```sh
npm ci --ignore-scripts
npm run bench
```

Raw samples, process medians, environment details, hashes, job order, and the computed ratios are written under `artifacts/bench/<run-id>/` (`report.json`, `raw.json`, `jobs.json`). The measured ratios apply only to the recorded environment; they are not a guarantee for every machine or Node.js version.

## Development

```sh
npm ci --ignore-scripts
npm run check:approved
npm run build
npm test
npm run coverage
npm run verify:pack
npm run check
npm run bench
```

Tests and benchmarks run against the built `dist/` output and the actual npm tarball. Comparison libraries in `devDependencies` exist only for benchmarking and are not runtime dependencies.

## License

Released under the MIT License. See [LICENSE](LICENSE).

Using this package in an application does not require adding a credit line to the product. If you copy, modify, or distribute the library itself or a library based on it, retain the copyright and permission notice from `LICENSE` in your notices or credits.

## Contributing

Issue and pull request rules are described in [CONTRIBUTING.md](CONTRIBUTING.md).
