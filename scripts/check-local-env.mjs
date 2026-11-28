#!/usr/bin/env node
// LOCAL DEVELOPMENT ONLY (PLAN.md section 4.6). Checks that the root .env.example and
// docker-compose.yml agree, and that values overridden for the api/web services are known to that
// app's env contract (its own .env.example, which each app's tests keep equal to its schema).
// Usage: node scripts/check-local-env.mjs   (exit code 1 on problems)
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

function parseEnvFile(text) {
  const out = new Map();
  for (const line of text.split('\n')) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (m) out.set(m[1], m[2].replace(/^"(.*)"$/, '$1'));
  }
  return out;
}

const problems = [];
const example = parseEnvFile(read('.env.example'));
// ignore full-line comments (the header documents the ${VAR} syntax)
const compose = read('docker-compose.yml')
  .split('\n')
  .filter((l) => !/^\s*#/.test(l))
  .join('\n');

// ${VAR}, ${VAR:-default}, ${VAR:?message}; "$${VAR}" is escaped (container-side) and ignored
const refs = new Map();
for (const m of compose.matchAll(/(?<!\$)\$\{([A-Z0-9_]+)(?:(:-|:\?)([^}]*))?\}/g)) {
  const [, name, op, arg] = m;
  const entry = refs.get(name) ?? { defaults: new Set(), required: false };
  if (op === ':-') entry.defaults.add(arg);
  if (op === ':?') entry.required = true;
  refs.set(name, entry);
}

for (const name of example.keys()) {
  if (!refs.has(name)) problems.push(`.env.example declares ${name} but docker-compose.yml does not use it`);
}
for (const [name, { defaults, required }] of refs) {
  if (!example.has(name)) {
    problems.push(`docker-compose.yml uses \${${name}} but .env.example does not declare it`);
    continue;
  }
  const documented = example.get(name);
  for (const d of defaults) {
    if (d !== documented) problems.push(`${name}: compose default "${d}" differs from .env.example "${documented}"`);
  }
  if (required && documented !== '') problems.push(`${name}: required in compose but .env.example has a value (secrets must be empty)`);
}

// environment: overrides of services that run the api or web images
const appKeys = { api: parseEnvFile(read('api/.env.example')), web: parseEnvFile(read('web/.env.example')) };
const serviceApp = { api: 'api', migrate: 'api', web: 'web' };
const lines = compose.split('\n');
let service = null;
let inEnv = false;
for (const line of lines) {
  const svc = /^ {2}([a-z0-9_-]+):\s*$/.exec(line);
  if (svc) {
    service = svc[1];
    inEnv = false;
    continue;
  }
  if (/^\S/.test(line)) service = null;
  if (!service) continue;
  if (/^ {4}environment:\s*$/.test(line)) {
    inEnv = true;
    continue;
  }
  if (inEnv && /^ {4}\S/.test(line)) inEnv = false;
  const kv = inEnv && /^ {6}([A-Z0-9_]+):/.exec(line);
  const app = serviceApp[service];
  if (kv && app && !appKeys[app].has(kv[1])) {
    problems.push(`service "${service}" overrides ${kv[1]}, which is not in ${app}/.env.example (the ${app} env schema)`);
  }
}

if (problems.length) {
  console.error(`Local env check failed:\n${problems.map((p) => `  - ${p}`).join('\n')}`);
  process.exit(1);
}
console.log('Local env check passed: .env.example, docker-compose.yml and app env contracts agree.');
