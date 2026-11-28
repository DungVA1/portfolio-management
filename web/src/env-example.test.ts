import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { clientEnvSchema, parseServerEnv, serverEnvSchema } from './env';

/** Minimal .env parser: KEY=VALUE lines, optional surrounding quotes, # comments. */
function parseEnvFile(content: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq < 0) continue;
    out[trimmed.slice(0, eq).trim()] = trimmed.slice(eq + 1).trim().replace(/^(['"])(.*)\1$/, '$2');
  }
  return out;
}

const example = parseEnvFile(readFileSync(resolve(__dirname, '../.env.example'), 'utf8'));
const schemaKeys = [...Object.keys(clientEnvSchema.shape), ...Object.keys(serverEnvSchema.shape)].sort();

describe('web/.env.example', () => {
  it('declares exactly the variables of the schemas', () => {
    expect(Object.keys(example).sort()).toEqual(schemaKeys);
  });

  it('documents the same defaults as the schema', () => {
    // parse with only the required variables so the schema applies its defaults
    const defaults = parseServerEnv({ INTERNAL_API_URL: 'http://x.local' });
    expect(example.NODE_ENV).toBe(defaults.NODE_ENV);
    expect(Number(example.PORT)).toBe(defaults.PORT);
  });

  it('contains values that pass validation', () => {
    expect(() => clientEnvSchema.parse({ NEXT_PUBLIC_API_URL: example.NEXT_PUBLIC_API_URL })).not.toThrow();
    expect(() => parseServerEnv(example)).not.toThrow();
  });

  it('contains no secret-looking variables', () => {
    expect(Object.keys(example).filter((k) => /SECRET|PASSWORD|TOKEN|KEY/.test(k))).toEqual([]);
  });
});
