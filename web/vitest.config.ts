import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./vitest.setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    // src/env.ts validates the client env on import; tests use a fixed, harmless value
    env: { NEXT_PUBLIC_API_URL: 'http://api.test.local' },
  },
});
