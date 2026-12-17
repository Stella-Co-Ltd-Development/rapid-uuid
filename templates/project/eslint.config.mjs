import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));

export default tseslint.config(
  {
    ignores: ['node_modules/**', 'dist/**', 'artifacts/**', '.tmp/**', 'specification/**'],
    linterOptions: { reportUnusedDisableDirectives: 'error' },
  },
  {
    files: ['**/*.mjs'],
    extends: [js.configs.recommended],
    languageOptions: { globals: globals.node, ecmaVersion: 'latest', sourceType: 'module' },
    rules: { eqeqeq: ['error', 'always'], 'no-var': 'error', 'prefer-const': 'error' },
  },
  {
    files: ['src/**/*.ts', 'test-types/**/*.ts'],
    extends: [js.configs.recommended, ...tseslint.configs.strictTypeChecked],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: root },
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-non-null-assertion': 'error',
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/ban-ts-comment': [
        'error',
        { 'ts-ignore': true, 'ts-nocheck': true, 'ts-check': false, 'ts-expect-error': true },
      ],
      eqeqeq: ['error', 'always'],
      'no-var': 'error',
      'prefer-const': 'error',
    },
  },
  {
    files: ['src/**/*.ts'],
    rules: {
      '@typescript-eslint/explicit-function-return-type': 'error',
      'no-console': 'error',
      'no-restricted-globals': [
        'error',
        'global',
        'globalThis',
        'setTimeout',
        'setInterval',
        'setImmediate',
        'fetch',
      ],
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '^(?!(?:node:crypto|node:buffer|[.]/generator[.]js)$).+',
              message: 'Runtime imports must follow the specification allowlist.',
            },
          ],
        },
      ],
      'no-restricted-syntax': [
        'error',
        { selector: 'AwaitExpression', message: 'The generator must stay synchronous.' },
        { selector: 'FunctionDeclaration[async=true]', message: 'No async runtime API.' },
        { selector: 'ArrowFunctionExpression[async=true]', message: 'No async runtime API.' },
        {
          selector: 'TSAsExpression',
          message: 'Do not bypass the runtime type contract with assertions.',
        },
        {
          selector: 'TSTypeAssertion',
          message: 'Do not bypass the runtime type contract with assertions.',
        },
        {
          selector: "MemberExpression[object.name='Math'][property.name='random']",
          message: 'Only node:crypto.randomFillSync supplies entropy.',
        },
        {
          selector: "NewExpression[callee.name='SharedArrayBuffer']",
          message: 'The entropy pool must remain private.',
        },
        {
          selector: "NewExpression[callee.name='Promise']",
          message: 'The generator must stay synchronous.',
        },
      ],
    },
  },
  {
    files: ['src/generator.ts'],
    rules: {
      // Approved exception: private pool and LUT accesses proven by the design.
      '@typescript-eslint/no-non-null-assertion': 'off',
    },
  },
  {
    files: ['test-types/**/*.ts'],
    rules: {
      '@typescript-eslint/ban-ts-comment': [
        'error',
        {
          'ts-ignore': true,
          'ts-nocheck': true,
          'ts-check': false,
          'ts-expect-error': 'allow-with-description',
          minimumDescriptionLength: 10,
        },
      ],
    },
  },
);
