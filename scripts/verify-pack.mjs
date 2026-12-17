import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, readdir, realpath, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const packageJsonPath = join(root, 'package.json');
const packageJson = JSON.parse(await readFile(packageJsonPath, 'utf8'));
const artifactsDir = join(root, 'artifacts');
const packArtifactsDir = join(artifactsDir, 'pack');
const tarballDir = join(artifactsDir, 'tarball');
const reportPath = join(packArtifactsDir, 'pack-report.json');

const allowedFiles = [
  'CHANGELOG.md',
  'LICENSE',
  'README.md',
  'dist/generator.d.ts',
  'dist/generator.js',
  'dist/index.d.ts',
  'dist/index.js',
  'package.json',
].sort();
const forbiddenPatterns = [
  /(^|\/)(src|test|test-types|bench|specification|reference|docs|scripts|templates)\//,
  /(^|\/)(node_modules|\.git|\.env[^/]*|\.tmp|artifacts)\//,
  /\.map$/,
  /\.(test|spec)\.[cm]?[jt]s$/,
  /(^|\/)\.DS_Store$/,
  /\.(pem|key|p12|crt)$/,
];
const subpaths = [
  `${packageJson.name}/generator`,
  `${packageJson.name}/internal`,
  `${packageJson.name}/dist/index.js`,
  `${packageJson.name}/package.json`,
];

function childEnv() {
  const env = { ...process.env };
  delete env.NODE_V8_COVERAGE;
  delete env.NODE_TEST_CONTEXT;
  env.npm_config_update_notifier = 'false';
  return env;
}

function findNpmCli() {
  const candidates = [];
  if (process.env.npm_execpath && process.env.npm_execpath.endsWith('.js')) {
    candidates.push(process.env.npm_execpath);
  }
  const nodeDir = dirname(process.execPath);
  candidates.push(join(nodeDir, 'node_modules', 'npm', 'bin', 'npm-cli.js'));
  candidates.push(join(nodeDir, '..', 'lib', 'node_modules', 'npm', 'bin', 'npm-cli.js'));
  return candidates.find((candidate) => existsSync(candidate)) ?? null;
}

function runNpm(args, options = {}) {
  const npmCli = findNpmCli();
  const command = npmCli ? process.execPath : process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const commandArgs = npmCli ? [npmCli, ...args] : args;
  const child = spawnSync(command, commandArgs, {
    cwd: options.cwd ?? root,
    encoding: 'utf8',
    env: childEnv(),
    maxBuffer: 64 * 1024 * 1024,
    shell: !npmCli && process.platform === 'win32',
    timeout: 180000,
  });
  if (child.error) {
    throw child.error;
  }
  assert.equal(
    child.status,
    0,
    `npm ${args.join(' ')} failed with status ${String(child.status)}\nstdout: ${child.stdout}\nstderr: ${child.stderr}`,
  );
  return child;
}

function parseJsonOutput(text, label) {
  try {
    return JSON.parse(text);
  } catch {
    const start = text.indexOf('[');
    const end = text.lastIndexOf(']');
    if (start !== -1 && end > start) {
      return JSON.parse(text.slice(start, end + 1));
    }
    throw new Error(`Could not parse JSON output from ${label}:\n${text}`);
  }
}

function packEntry(text, label) {
  const parsed = parseJsonOutput(text, label);
  assert.ok(Array.isArray(parsed) && parsed.length === 1, `${label} did not return one package.`);
  return parsed[0];
}

function fileList(entry) {
  return (entry.files ?? []).map((file) => file.path).sort();
}

function assertAllowedFiles(files, label) {
  const forbidden = files.filter((file) => forbiddenPatterns.some((pattern) => pattern.test(file)));
  assert.deepEqual(forbidden, [], `${label} contains forbidden files: ${forbidden.join(', ')}`);
  assert.deepEqual(files, allowedFiles, `${label} file list differs from the allowed list.`);
}

function runNode(args, options = {}) {
  return spawnSync(process.execPath, args, {
    cwd: options.cwd ?? root,
    encoding: 'utf8',
    env: childEnv(),
    maxBuffer: 16 * 1024 * 1024,
    timeout: 120000,
  });
}

const report = {
  status: 'FAIL',
  generated_at: new Date().toISOString(),
  node: process.version,
  package_name: packageJson.name,
  allowed_files: allowedFiles,
  dry_run: {},
  actual: {},
  package: {},
  consumer: {},
};

let consumerDir;
try {
  await mkdir(packArtifactsDir, { recursive: true });
  await mkdir(tarballDir, { recursive: true });
  for (const name of await readdir(tarballDir)) {
    if (name.endsWith('.tgz')) {
      await rm(join(tarballDir, name), { force: true });
    }
  }

  const dryRun = packEntry(
    runNpm(['pack', '--dry-run', '--json', '--ignore-scripts']).stdout,
    'npm pack --dry-run',
  );
  const dryFiles = fileList(dryRun);
  assertAllowedFiles(dryFiles, 'Dry-run tarball');
  report.dry_run = {
    files: dryFiles,
    entry_count: dryRun.entryCount,
    unpacked_size: dryRun.unpackedSize,
  };

  const packed = packEntry(
    runNpm(['pack', '--json', '--ignore-scripts', '--pack-destination', tarballDir]).stdout,
    'npm pack',
  );
  const actualFiles = fileList(packed);
  assertAllowedFiles(actualFiles, 'Actual tarball');
  const tarballPath = join(tarballDir, basename(packed.filename));
  const tarballBytes = await readFile(tarballPath);
  const tarballStat = await stat(tarballPath);
  report.actual = {
    files: actualFiles,
    tarball: {
      filename: basename(tarballPath),
      path: tarballPath.slice(root.length).replaceAll('\\', '/'),
      size: tarballStat.size,
      unpacked_size: packed.unpackedSize,
      shasum: packed.shasum,
      integrity: packed.integrity,
      sha256: createHash('sha256').update(tarballBytes).digest('hex'),
    },
  };

  consumerDir = await mkdtemp(join(tmpdir(), 'fast-uuid-consumer-'));
  await writeFile(
    join(consumerDir, 'package.json'),
    `${JSON.stringify(
      {
        name: 'fast-uuid-pack-consumer',
        private: true,
        type: 'module',
      },
      null,
      2,
    )}\n`,
  );

  const install = runNpm(
    [
      'install',
      '--ignore-scripts',
      '--omit=dev',
      '--no-audit',
      '--no-fund',
      '--no-package-lock',
      tarballPath,
    ],
    { cwd: consumerDir },
  );
  report.consumer.install = {
    exit_code: install.status,
    stderr: install.stderr.trim(),
  };

  const installedRoot = join(consumerDir, 'node_modules', ...packageJson.name.split('/'));
  const installedPackage = JSON.parse(await readFile(join(installedRoot, 'package.json'), 'utf8'));
  const topLevelModules = (await readdir(join(consumerDir, 'node_modules'))).filter(
    (name) => !name.startsWith('.'),
  );
  const scopedModules = packageJson.name.startsWith('@')
    ? await readdir(join(consumerDir, 'node_modules', packageJson.name.split('/')[0]))
    : [];
  const dependencyKeys = [
    'dependencies',
    'peerDependencies',
    'optionalDependencies',
    'bundledDependencies',
    'bundleDependencies',
  ];
  const runtimeDependenciesZero = dependencyKeys.every((key) => {
    const value = installedPackage[key];
    if (value === undefined) {
      return true;
    }
    if (Array.isArray(value)) {
      return value.length === 0;
    }
    return typeof value === 'object' && value !== null && Object.keys(value).length === 0;
  });
  const exportKeys = Object.keys(installedPackage.exports ?? {});
  const rootCondition = installedPackage.exports?.['.'] ?? {};
  const rootConditions = Object.keys(rootCondition);
  const exportsRootOnly =
    exportKeys.length === 1 &&
    exportKeys[0] === '.' &&
    rootConditions.length === 2 &&
    rootConditions[0] === 'types' &&
    rootConditions[1] === 'import' &&
    rootCondition.types === './dist/index.d.ts' &&
    rootCondition.import === './dist/index.js';
  const expectedEngines = '^22.24.0 || ^24.24.0 || ^26.15.0';
  const packageChecks = {
    name: installedPackage.name === packageJson.name,
    version: installedPackage.version === packageJson.version,
    publishable: installedPackage.private !== true,
    type_module: installedPackage.type === 'module',
    engines: installedPackage.engines?.node === expectedEngines,
    exports_root_only: exportsRootOnly,
    runtime_dependencies_zero: runtimeDependenciesZero,
    isolated_node_modules:
      topLevelModules.length === 1 &&
      topLevelModules[0] === packageJson.name.split('/')[0] &&
      (!packageJson.name.startsWith('@') || scopedModules.length === 1),
    shipped_readme: existsSync(join(installedRoot, 'README.md')),
    shipped_changelog: existsSync(join(installedRoot, 'CHANGELOG.md')),
    shipped_license: existsSync(join(installedRoot, 'LICENSE')),
    shipped_dist:
      existsSync(join(installedRoot, 'dist', 'index.js')) &&
      existsSync(join(installedRoot, 'dist', 'index.d.ts')) &&
      existsSync(join(installedRoot, 'dist', 'generator.js')) &&
      existsSync(join(installedRoot, 'dist', 'generator.d.ts')),
  };
  report.package = {
    name: installedPackage.name,
    version: installedPackage.version,
    private: installedPackage.private,
    license: installedPackage.license,
    exports: installedPackage.exports,
    engines: installedPackage.engines,
    runtime_dependencies_zero: runtimeDependenciesZero,
    installed_dependency_keys: dependencyKeys.filter((key) => installedPackage[key] !== undefined),
    checks: packageChecks,
    installed_sha256: createHash('sha256')
      .update(await readFile(join(installedRoot, 'package.json')))
      .digest('hex'),
  };
  for (const [name, passed] of Object.entries(packageChecks)) {
    assert.equal(passed, true, `Installed package check failed: ${name}`);
  }

  const runtimeScript = `
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const subpaths = ${JSON.stringify(subpaths)};
const api = await import(${JSON.stringify(packageJson.name)});
const keys = Object.keys(api);
const onlyRootExport = keys.length === 1 && keys[0] === 'v4' && !Object.hasOwn(api, 'default');
assert.equal(onlyRootExport, true);
const uuid = api.v4();
const uuidValid = typeof uuid === 'string' && UUID_V4.test(uuid);
assert.equal(uuidValid, true);
const rejectedSubpaths = [];
for (const specifier of subpaths) {
  let loaded = false;
  try {
    await import(specifier);
    loaded = true;
  } catch (error) {
    if (error?.code !== 'ERR_PACKAGE_PATH_NOT_EXPORTED' && error?.code !== 'ERR_MODULE_NOT_FOUND') {
      throw error;
    }
  }
  assert.equal(loaded, false, \`Unexpectedly imported subpath: \${specifier}\`);
  rejectedSubpaths.push(specifier);
}

let requireRejected = false;
let requireError = null;
try {
  const require = createRequire(import.meta.url);
  require(${JSON.stringify(packageJson.name)});
} catch (error) {
  requireRejected = true;
  requireError = { code: error?.code ?? null, message: error instanceof Error ? error.message : String(error) };
}
assert.equal(requireRejected, true, 'The package unexpectedly resolved through require().');

process.stdout.write(JSON.stringify({ onlyRootExport, uuid, uuidValid, rejectedSubpaths, requireRejected, requireError, keys }));
`;
  await writeFile(join(consumerDir, 'runtime.mjs'), runtimeScript);
  const runtimeChild = runNode([join(consumerDir, 'runtime.mjs')], { cwd: consumerDir });
  assert.equal(
    runtimeChild.status,
    0,
    `Runtime consumer failed\nstdout: ${runtimeChild.stdout}\nstderr: ${runtimeChild.stderr}`,
  );
  const runtimeResult = JSON.parse(runtimeChild.stdout);
  assert.deepEqual(runtimeResult.rejectedSubpaths, subpaths);
  report.consumer.runtime = {
    exit_code: runtimeChild.status,
    stderr: runtimeChild.stderr,
    result: runtimeResult,
  };

  const typesDir = join(consumerDir, 'types');
  await mkdir(typesDir, { recursive: true });
  await writeFile(
    join(typesDir, 'positive.ts'),
    `import { v4 } from '${packageJson.name}';\n\nconst id: string = v4();\nconst signature: () => string = v4;\n\nexport { id, signature };\n`,
  );
  const negativeSource = `import type { Buffer } from 'node:buffer';
import { v4 } from '${packageJson.name}';

const valid: string = v4();

export function rejectsArgument(): void {
  // @ts-expect-error T-15 consumer: v4 accepts no arguments.
  v4({});
}

// @ts-expect-error T-15 consumer: v4 returns a string, not a Promise.
const pending: Promise<string> = v4();

// @ts-expect-error T-15 consumer: v4 returns a string, not a Buffer.
const buffer: Buffer = v4();

// @ts-expect-error T-15 consumer: the package has no default export.
import defaultUUID from '${packageJson.name}';

// @ts-expect-error T-15 consumer: the package has no fastUUID named export.
import { fastUUID } from '${packageJson.name}';

// @ts-expect-error T-15 consumer: the package has no generator subpath export.
import { v4 as subpathUUID } from '${packageJson.name}/generator';

void valid;
void pending;
void buffer;
void defaultUUID;
void fastUUID;
void subpathUUID;
`;
  await writeFile(join(typesDir, 'negative.ts'), negativeSource);
  const negativeCases = [...negativeSource.matchAll(/@ts-expect-error/g)].length;
  assert.equal(negativeCases, 6, 'Expected six negative type cases.');
  await writeFile(
    join(typesDir, 'tsconfig.json'),
    `${JSON.stringify(
      {
        compilerOptions: {
          target: 'ES2022',
          lib: ['ES2022'],
          module: 'NodeNext',
          moduleResolution: 'NodeNext',
          strict: true,
          noUncheckedIndexedAccess: true,
          exactOptionalPropertyTypes: true,
          noImplicitReturns: true,
          noFallthroughCasesInSwitch: true,
          noUnusedLocals: true,
          noUnusedParameters: true,
          forceConsistentCasingInFileNames: true,
          skipLibCheck: false,
          noEmit: true,
          types: ['node'],
          typeRoots: [join(root, 'node_modules', '@types')],
        },
        include: ['positive.ts', 'negative.ts'],
      },
      null,
      2,
    )}\n`,
  );
  const tsc = join(root, 'node_modules', 'typescript', 'bin', 'tsc');
  const typeChild = runNode(
    [tsc, '--noEmit', '-p', join(typesDir, 'tsconfig.json'), '--listFiles'],
    {
      cwd: typesDir,
    },
  );
  assert.equal(
    typeChild.status,
    0,
    `Type consumer failed\nstdout: ${typeChild.stdout}\nstderr: ${typeChild.stderr}`,
  );
  const canonicalPath = async (filePath) => {
    let resolved = filePath;
    try {
      resolved = await realpath(filePath);
    } catch {
      // Keep the reported path when it is not directly addressable.
    }
    const normalized = resolved.replaceAll('\\', '/');
    return process.platform === 'win32' ? normalized.toLowerCase() : normalized;
  };
  const listedPaths = await Promise.all(
    typeChild.stdout
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map(canonicalPath),
  );
  const installedDistPath = join(installedRoot, 'dist', 'index.d.ts');
  const installedDist = installedDistPath.replaceAll('\\', '/');
  const repositoryDistPath = join(root, 'dist', 'index.d.ts');
  const publicTypesResolved = listedPaths.includes(await canonicalPath(installedDistPath));
  assert.equal(
    publicTypesResolved,
    true,
    'The consumer did not resolve the installed public .d.ts.',
  );
  assert.equal(
    listedPaths.includes(await canonicalPath(repositoryDistPath)),
    false,
    'The consumer accidentally resolved the repository dist declarations.',
  );
  report.consumer.types = {
    exit_code: typeChild.status,
    stderr: typeChild.stderr,
    result: {
      publicTypesResolved,
      negativeCasesPassed: negativeCases,
      resolvedPublicDeclaration: installedDist,
    },
  };

  report.status = 'PASS';
  await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`);
  console.log(`Pack verification passed: ${report.actual.tarball.filename}`);
  console.log(`SHA-256: ${report.actual.tarball.sha256}`);
} catch (error) {
  report.error = error instanceof Error ? error.message : String(error);
  await mkdir(packArtifactsDir, { recursive: true });
  await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`);
  throw error;
} finally {
  if (consumerDir) {
    await rm(consumerDir, { recursive: true, force: true });
  }
}
