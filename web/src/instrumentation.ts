// Runs once when a Next.js server instance starts: fail fast on invalid server env (PLAN.md 4.4).
export async function register(): Promise<void> {
  // `process.env.NEXT_RUNTIME` must be a literal here: Next.js replaces it at compile time so the
  // Node-only validation (it calls process.exit) is dropped from the Edge bundle. Documented ESLint
  // exception in eslint.config.mjs; all real configuration is still read only in src/env.ts.
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { validateServerEnvAtStartup } = await import('./env');
    validateServerEnvAtStartup();
  }
}
