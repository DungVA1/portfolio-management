import { defineConfig } from 'vitest/config';

// End-to-end tests need the local PostgreSQL and Redis (docker compose up -d postgres redis).
// They use a separate "<db>_test" database and Redis database 15, derived from api/.env.
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['test/e2e/**/*.e2e-spec.ts'],
    globalSetup: ['./test/e2e/global-setup.ts'],
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
