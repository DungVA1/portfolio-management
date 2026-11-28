import { describe, expect, it } from 'vitest';
import { EnvValidationError, parseClientEnv, parseServerEnv } from './env';

const validServer = { NODE_ENV: 'production', PORT: '3000', INTERNAL_API_URL: 'http://api:3001' };

function problemsOf(fn: () => unknown): string[] {
  try {
    fn();
  } catch (error) {
    if (error instanceof EnvValidationError) return error.problems;
    throw error;
  }
  throw new Error('expected EnvValidationError');
}

describe('client env', () => {
  it('accepts a valid URL and strips the trailing slash', () => {
    expect(parseClientEnv({ NEXT_PUBLIC_API_URL: 'https://api.example.com/' })).toEqual({
      NEXT_PUBLIC_API_URL: 'https://api.example.com',
    });
  });

  it('requires NEXT_PUBLIC_API_URL (missing or empty)', () => {
    expect(problemsOf(() => parseClientEnv({}))).toEqual(['NEXT_PUBLIC_API_URL: is required']);
    expect(problemsOf(() => parseClientEnv({ NEXT_PUBLIC_API_URL: '' }))).toEqual(['NEXT_PUBLIC_API_URL: is required']);
  });

  it('rejects malformed and non-http URLs', () => {
    expect(problemsOf(() => parseClientEnv({ NEXT_PUBLIC_API_URL: 'not-a-url' }))[0]).toMatch(/^NEXT_PUBLIC_API_URL: /);
    expect(problemsOf(() => parseClientEnv({ NEXT_PUBLIC_API_URL: 'ftp://x.example.com' }))[0]).toMatch(/http/);
  });
});

describe('server env', () => {
  it('parses a valid config', () => {
    expect(parseServerEnv(validServer)).toEqual({ NODE_ENV: 'production', PORT: 3000, INTERNAL_API_URL: 'http://api:3001' });
  });

  it('applies defaults for NODE_ENV and PORT', () => {
    expect(parseServerEnv({ INTERNAL_API_URL: 'http://localhost:3001' })).toEqual({
      NODE_ENV: 'development',
      PORT: 3000,
      INTERNAL_API_URL: 'http://localhost:3001',
    });
  });

  it('requires INTERNAL_API_URL', () => {
    expect(problemsOf(() => parseServerEnv({ ...validServer, INTERNAL_API_URL: undefined }))).toEqual([
      'INTERNAL_API_URL: is required',
    ]);
  });

  it.each(['abc', '0', '70000', '3000.5'])('rejects PORT=%s', (port) => {
    expect(problemsOf(() => parseServerEnv({ ...validServer, PORT: port }))[0]).toMatch(/^PORT: /);
  });

  it('rejects an unknown NODE_ENV', () => {
    expect(problemsOf(() => parseServerEnv({ ...validServer, NODE_ENV: 'staging' }))[0]).toMatch(/^NODE_ENV: /);
  });

  it('lists every problem at once', () => {
    const problems = problemsOf(() => parseServerEnv({ PORT: 'x', NODE_ENV: 'nope' }));
    expect(problems.map((p) => p.split(':')[0]).sort()).toEqual(['INTERNAL_API_URL', 'NODE_ENV', 'PORT']);
  });

  it('ignores unknown variables', () => {
    expect(parseServerEnv({ ...validServer, PATH: '/usr/bin', HOME: '/root' })).not.toHaveProperty('PATH');
  });

  it('never prints values in the error output', () => {
    const secretLooking = 'http//user:SuperSecretPassword123@internal';
    let message = '';
    try {
      parseServerEnv({ INTERNAL_API_URL: secretLooking, PORT: 'hunter2-port' });
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toContain('INTERNAL_API_URL');
    expect(message).not.toContain('SuperSecretPassword123');
    expect(message).not.toContain('hunter2');
  });
});
