import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

const project = new URL('../', import.meta.url);
const approvedURL = new URL('specification/approved/fast-uuid.ts', project);
const metadataURL = new URL('specification/approved/IMPLEMENTATION.json', project);
const candidateURL = new URL('src/generator.ts', project);

const [approved, candidate, metadataText] = await Promise.all([
  readFile(approvedURL, 'utf8'),
  readFile(candidateURL, 'utf8'),
  readFile(metadataURL, 'utf8'),
]);
const metadata = JSON.parse(metadataText);
const digest = createHash('sha256').update(approved).digest('hex');
assert.equal(digest, metadata.sha256, 'The approved implementation was modified.');

function emittedJavaScript(source) {
  const result = ts.transpileModule(source, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
      verbatimModuleSyntax: true,
      removeComments: true,
      newLine: ts.NewLineKind.LineFeed,
    },
  });
  return result.outputText
    .split('\n')
    .filter((line) => line.trim() !== '')
    .join('\n')
    .trim();
}

assert.equal(
  emittedJavaScript(candidate),
  emittedJavaScript(approved),
  'src/generator.ts must preserve the benchmarked implementation. Only comments, formatting and erased types may change.',
);
console.log('Approved implementation check passed.');
