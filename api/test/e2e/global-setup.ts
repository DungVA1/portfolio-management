import { execFileSync } from 'node:child_process';
import { testEnv } from './test-env.js';

/**
 * Apply migrations to the "<db>_test" database before the e2e run (non-destructive).
 * Tests create unique users, so no reset is needed between runs.
 */
export default function setup(): void {
  const env = testEnv(); // throws unless the database name ends with _test
  execFileSync('npx', ['prisma', 'migrate', 'deploy'], {
    stdio: 'pipe',
    env: { ...process.env, DATABASE_URL: env.DATABASE_URL },
  });
}
