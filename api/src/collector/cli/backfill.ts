// One-off import of daily history from the configured price source (PLAN.md section 7).
//
//   npm run price:backfill                       # last 30 days up to yesterday (Vietnam time)
//   npm run price:backfill -- --days 60
//   npm run price:backfill -- --from 2026-10-28 --to 2026-11-27
//   npm run price:backfill -- --year-to-date     # from 1 January of the current year (Vietnam time)
//   npm run price:backfill -- --days 365         # one year back (npm run price:backfill:1y)
//   npm run price:backfill -- --dry-run          # fetch and validate, write nothing
//   docker compose exec api node dist/collector/cli/backfill.js --days 30
//
// Safe to re-run: days that already have a stored price are not requested again, rows are unique
// per (source, product, time), and collected prices are never overwritten. Requests are sent one
// day at a time, 2 seconds apart.
import { parseArgs } from 'node:util';
import { NestFactory } from '@nestjs/core';
import { addDays, vnDayKey } from '../../common/timezone.js';
import { loadEnv } from '../../config/env.js';
import { BackfillModule } from '../backfill.module.js';
import { BackfillService } from '../backfill.service.js';

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MAX_DAYS = 366;

function usage(message: string): never {
  console.error(`${message}\nUsage: backfill [--days N | --year-to-date | --from yyyy-mm-dd [--to yyyy-mm-dd]] [--dry-run]`);
  process.exit(2);
}

const { values } = parseArgs({
  options: {
    days: { type: 'string' },
    from: { type: 'string' },
    to: { type: 'string' },
    'year-to-date': { type: 'boolean', default: false },
    'dry-run': { type: 'boolean', default: false },
  },
  strict: true,
});

const yesterday = addDays(vnDayKey(new Date()), -1); // today is left to the live collector
const to = values.to ?? yesterday;
const days = values.days === undefined ? 30 : Number(values.days);
if (!Number.isInteger(days) || days < 1 || days > MAX_DAYS) usage(`--days must be an integer from 1 to ${MAX_DAYS}`);
if (values['year-to-date'] && (values.from || values.days)) usage('--year-to-date cannot be combined with --from or --days');
const from = values['year-to-date'] ? `${vnDayKey(new Date()).slice(0, 4)}-01-01` : (values.from ?? addDays(to, -(days - 1)));
if (!DAY.test(from) || !DAY.test(to)) usage('--from and --to must be yyyy-mm-dd');
if (from > to) usage('--from must not be after --to');
if (to > yesterday) usage(`--to must be ${yesterday} or earlier (today is collected live)`);
if (addDays(from, MAX_DAYS) <= to) usage(`at most ${MAX_DAYS} days per run`);

const env = loadEnv();
const app = await NestFactory.createApplicationContext(BackfillModule.register(env), { logger: ['log', 'warn', 'error'] });
try {
  const dryRun = values['dry-run'] ?? false;
  console.log(`Backfilling ${from} .. ${to} from ${env.PRICE_SOURCE}${dryRun ? ' (dry run)' : ''}`);
  const r = await app.get(BackfillService).run(from, to, { dryRun });
  console.log(
    `Done: fetched=${r.accepted.length + r.skipped.length + r.rejected.length} accepted=${r.accepted.length} ` +
      `inserted=${r.inserted} skipped=${r.skipped.length} rejected=${r.rejected.length} unavailable=${r.fetchFailures.length} ` +
      `alreadyStored=${r.alreadyStored}`,
  );
  if (r.rejected.length) process.exitCode = 1;
} catch (e) {
  console.error(`Backfill failed: ${e instanceof Error ? e.message : 'unknown error'}`);
  process.exitCode = 1;
} finally {
  await app.close();
}
