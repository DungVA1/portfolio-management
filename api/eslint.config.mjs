// @ts-check
import js from '@eslint/js';
import n from 'eslint-plugin-n';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist/**', 'coverage/**', 'src/generated/**', 'node_modules/**', 'api/**', 'public/**', '.vercel/**'] }, // api/ is the Vercel entry that re-exports dist
  js.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: {
      globals: { ...globals.node },
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    plugins: { n },
    rules: {
      // PLAN.md section 4.1: only src/config/env.ts may read process.env.
      'n/no-process-env': 'error',
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    },
  },
  {
    // Exception 1: the api's single env module (PLAN.md section 4).
    // Exception 2: the e2e global setup, which runs the Prisma CLI in a child process and must pass
    //              PATH etc. through to it. It never reads app configuration from process.env.
    files: ['src/config/env.ts', 'test/e2e/global-setup.ts'],
    rules: { 'n/no-process-env': 'off' },
  },
  {
    files: ['**/*.spec.ts', '**/*.e2e-spec.ts', 'test/**/*.ts'],
    rules: {
      '@typescript-eslint/no-unsafe-assignment': 'off',
      '@typescript-eslint/no-unsafe-member-access': 'off',
      '@typescript-eslint/no-unsafe-argument': 'off',
      '@typescript-eslint/no-unsafe-call': 'off',
      '@typescript-eslint/unbound-method': 'off',
    },
  },
  {
    files: ['*.mjs', '*.config.ts', 'prisma.config.ts'],
    extends: [tseslint.configs.disableTypeChecked],
  },
);
