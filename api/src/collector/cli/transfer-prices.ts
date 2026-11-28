// Copies only local GoldPrice rows over the authenticated API. Defaults to a read-only dry run.
// The destination COLLECT_SECRET is read from stdin, never from command arguments or logs.
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { loadEnv } from '../../config/env.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { PriceTransferError, transferGoldPrices } from '../price-transfer.js';
import type { PriceTransferPoint } from '../price-import.dto.js';

let prisma: PrismaService | undefined;
try {
  const { values } = parseArgs({ options: {
    target: { type: 'string' }, apply: { type: 'boolean', default: false },
    'dry-run': { type: 'boolean', default: false }, 'batch-size': { type: 'string' },
  }, strict: true });
  if (values.apply && values['dry-run']) throw new PriceTransferError('Choose either --apply or --dry-run');
  if (values.apply && process.stdin.isTTY) throw new PriceTransferError('Pipe the destination COLLECT_SECRET on stdin; do not pass it as an argument');
  const secret = values.apply ? readFileSync(0, 'utf8').trim() : undefined;
  const env = loadEnv();
  prisma = new PrismaService(env);
  const database = prisma;
  const cutoff = new Date();
  async function* readRows(): AsyncGenerator<PriceTransferPoint> {
    let cursor: string | undefined;
    while (true) {
      const rows = await database.goldPrice.findMany({
        where: { fetchedAt: { lte: cutoff } }, orderBy: { id: 'asc' }, take: 100,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
        select: { id: true, source: true, productCode: true, buyPrice: true, sellPrice: true, sourceUpdatedAt: true, fetchedAt: true },
      });
      if (!rows.length) return;
      for (const row of rows) yield {
        source: row.source, productCode: row.productCode,
        buyPrice: row.buyPrice.toString(), sellPrice: row.sellPrice.toString(),
        sourceUpdatedAt: row.sourceUpdatedAt.toISOString(), fetchedAt: row.fetchedAt.toISOString(),
      };
      cursor = rows[rows.length - 1]!.id;
    }
  }
  const result = await transferGoldPrices(readRows, {
    apply: values.apply, target: values.target, secret,
    batchSize: values['batch-size'] === undefined ? undefined : Number(values['batch-size']),
    onProgress: (message) => console.log(message),
  });
  console.log(JSON.stringify(result));
} catch (error) {
  console.error(error instanceof PriceTransferError ? error.message : 'Price transfer failed; check command options and local database configuration');
  process.exitCode = 1;
} finally {
  await prisma?.$disconnect().catch(() => { console.error('Failed to close the local database connection'); process.exitCode = 1; });
}
