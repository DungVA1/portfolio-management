import js from '@eslint/js';
import nextPlugin from '@next/eslint-plugin-next';
import n from 'eslint-plugin-n';
import reactHooks from 'eslint-plugin-react-hooks';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';

export default defineConfig(
  { ignores: ['.next/**', 'node_modules/**', 'coverage/**', 'next-env.d.ts'] },
  js.configs.recommended,
  tseslint.configs.recommended,
  reactHooks.configs.flat.recommended,
  nextPlugin.configs['core-web-vitals'],
  {
    plugins: { n },
    rules: {
      // PLAN.md section 4.1: only src/env.ts may read process.env
      'n/no-process-env': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    },
  },
  {
    // Exception (the only one): the env module is the single place that reads process.env.
    files: ['src/env.ts'],
    rules: { 'n/no-process-env': 'off' },
  },
  {
    // Exception: src/instrumentation.ts reads only the framework-provided `process.env.NEXT_RUNTIME`
    // literal, which Next.js inlines at compile time to drop Node-only code from the Edge bundle.
    files: ['src/instrumentation.ts'],
    rules: { 'n/no-process-env': 'off' },
  },
);
