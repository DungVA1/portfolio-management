import 'reflect-metadata';
import { hashPassword } from '../auth/password.js';
import { loadDatabaseEnv } from '../config/env.js';
import { DEFAULT_FREE_LIMITS } from '../entitlements/plans.js';
import { DEFAULT_PORTFOLIO_NAME } from '../users/users.service.js';
import { PrismaService } from './prisma.service.js';

const INITIAL_ADMIN_EMAIL = 'admin@pflm.com';
// Bootstrap credential requested for initialization. Never restore it on subsequent seeds.
const INITIAL_ADMIN_PASSWORD = 'Admin@123456';

class SeedError extends Error {}

const prisma = new PrismaService(loadDatabaseEnv());
try {
  const created = await prisma.$transaction(async (tx) => {
    // Serialize concurrent initializations so only one account/default portfolio is created.
    await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(762930114)`;
    await tx.plan.upsert({
      where: { code: 'FREE' }, update: {},
      create: { code: 'FREE', name: 'Free', ...DEFAULT_FREE_LIMITS },
    });
    const pro = await tx.plan.upsert({
      where: { code: 'PRO' }, update: {},
      create: { code: 'PRO', name: 'Pro', maxPortfolios: null, maxTransactionsPerPortfolio: null },
    });
    const existing = await tx.user.findUnique({
      where: { email: INITIAL_ADMIN_EMAIL }, select: { type: true },
    });
    if (existing) {
      if (existing.type !== 'ADMIN') {
        throw new SeedError('The initial administrator email belongs to a non-admin account; initialization stopped without changing it');
      }
      return false;
    }
    if (!pro.isActive) throw new SeedError('Activate the PRO plan before creating the initial administrator');
    await tx.user.create({
      data: {
        email: INITIAL_ADMIN_EMAIL, name: 'Administrator', type: 'ADMIN', planCode: 'PRO',
        passwordHash: await hashPassword(INITIAL_ADMIN_PASSWORD),
        portfolios: { create: { name: DEFAULT_PORTFOLIO_NAME, assetType: 'GOLD' } },
      },
    });
    return true;
  }, { timeout: 15000 });
  console.log(created
    ? `Initial ADMIN/PRO account created: ${INITIAL_ADMIN_EMAIL}. Change its password in Account settings after initialization.`
    : 'Initial administrator already exists; credentials, role, plan and portfolios preserved.');
} catch (error) {
  console.error(error instanceof SeedError ? error.message : 'Database seed failed; check the database connection and apply migrations first');
  process.exitCode = 1;
} finally {
  await prisma.$disconnect().catch(() => {
    console.error('Failed to close the seed database connection');
    process.exitCode = 1;
  });
}
