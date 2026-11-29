import 'reflect-metadata';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { parseArgs } from 'node:util';
import { length as stringLength } from 'class-validator';
import { NAME_MAX, PASSWORD_MAX, PASSWORD_MIN } from '../../auth/auth.dto.js';
import { hashPassword } from '../../auth/password.js';
import { EMAIL_PATTERN } from '../../common/validation.js';
import { loadEnv } from '../../config/env.js';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { DEFAULT_PORTFOLIO_NAME } from '../users.service.js';

const HELP = `Create a new ADMIN account on the active PRO plan.

Usage (run from api/):
  npm run admin:create -- --email admin@example.com [--name "Administrator"]
  node dist/users/cli/create-admin.js --email admin@example.com --password-stdin

The interactive password prompt is hidden and asks for confirmation.
--password-stdin reads one password line from stdin for automation.
Passwords must contain ${PASSWORD_MIN}-${PASSWORD_MAX} characters. Never pass a password as a command argument.
Uses the API's validated environment, including DATABASE_URL (api/.env or environment).
Run database migrations first. Existing accounts and plan settings are never modified.
`;

class AdminCreationError extends Error {}

async function readPassword(fromStdin: boolean): Promise<string> {
  if (fromStdin) {
    let input = '';
    process.stdin.setEncoding('utf8');
    for await (const chunk of process.stdin as AsyncIterable<string>) {
      input += chunk;
      if (input.length > 4096) throw new AdminCreationError('Password input is too long');
    }
    const password = input.replace(/\r?\n$/, '');
    if (/[\r\n]/.test(password)) throw new AdminCreationError('Provide exactly one password line on stdin');
    return password;
  }
  if (!process.stdin.isTTY || !process.stderr.isTTY) {
    throw new AdminCreationError('Use an interactive terminal or supply --password-stdin');
  }
  let muted = false;
  const output = new Writable({
    write(chunk: Buffer, _encoding, callback) {
      if (!muted) process.stderr.write(chunk);
      callback();
    },
  });
  const readline = createInterface({ input: process.stdin, output, terminal: true, historySize: 0 });
  const abort = new AbortController();
  readline.on('SIGINT', () => abort.abort());
  readline.on('close', () => abort.abort());
  async function question(prompt: string): Promise<string> {
    muted = false;
    const response = readline.question(prompt, { signal: abort.signal });
    muted = true;
    try {
      return await response;
    } finally {
      muted = false;
      process.stderr.write('\n');
    }
  }
  try {
    const password = await question('Password: ');
    const confirmation = await question('Confirm password: ');
    if (password !== confirmation) throw new AdminCreationError('Passwords do not match');
    return password;
  } catch (error) {
    if (error instanceof AdminCreationError) throw error;
    throw new AdminCreationError('Password entry cancelled');
  } finally {
    readline.close();
    output.end();
  }
}

let prisma: PrismaService | undefined;
try {
  const { values } = parseArgs({
    options: {
      email: { type: 'string' }, name: { type: 'string' },
      'password-stdin': { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false },
    },
    strict: true,
    allowPositionals: false,
  });
  if (values.help) {
    console.log(HELP);
  } else {
    const email = values.email?.trim().toLowerCase();
    const name = values.name?.trim() || null;
    if (!email || email.length > 254 || !EMAIL_PATTERN.test(email)) {
      throw new AdminCreationError('Provide a valid --email (at most 254 characters)');
    }
    if (name && !stringLength(name, 0, NAME_MAX)) {
      throw new AdminCreationError(`Display name must be at most ${NAME_MAX} characters`);
    }
    const password = await readPassword(values['password-stdin']);
    if (!stringLength(password, PASSWORD_MIN, PASSWORD_MAX)) {
      throw new AdminCreationError(`Password must contain ${PASSWORD_MIN}-${PASSWORD_MAX} characters`);
    }
    const env = loadEnv();
    prisma = new PrismaService(env);
    const plan = await prisma.plan.findUnique({ where: { code: 'PRO' }, select: { isActive: true } });
    if (!plan?.isActive) throw new AdminCreationError('An active PRO plan is required; run migrations and check plan settings');
    const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (existing) throw new AdminCreationError('An account with this email already exists; no changes made');
    const passwordHash = await hashPassword(password);
    const user = await prisma.user.create({
      data: {
        email, name, passwordHash, type: 'ADMIN', planCode: 'PRO',
        portfolios: { create: { name: DEFAULT_PORTFOLIO_NAME, assetType: 'GOLD' } },
      },
      select: { id: true, email: true, type: true, planCode: true },
    });
    console.log(`Created ${user.email} (id: ${user.id}, role: ${user.type}, plan: ${user.planCode})`);
  }
} catch (error) {
  if (error instanceof AdminCreationError) console.error(error.message);
  else if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
    console.error('An account with this email already exists; no changes made');
  } else {
    console.error('Admin creation failed; check command options, database connection and migrations. Use --help for usage.');
  }
  process.exitCode = 1;
} finally {
  await prisma?.$disconnect().catch(() => {
    console.error('Failed to close the database connection');
    process.exitCode = 1;
  });
}
