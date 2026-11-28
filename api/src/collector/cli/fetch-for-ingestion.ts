// Run on the scheduled GitHub runner, which fetches BTMC before submitting to the API.
// stdout is the JSON request body; diagnostics go to stderr. No database/Redis access.
import { BtmcAdapter } from '../adapters/btmc.adapter.js';

try {
  const points = await new BtmcAdapter().fetchLatest();
  if (points.length !== 1) throw new Error('Expected one SJC price from BTMC');
  console.log(JSON.stringify({ points: points.map((p) => ({
    productCode: p.productCode,
    buyPrice: p.buyPrice.toString(),
    sellPrice: p.sellPrice.toString(),
    sourceUpdatedAt: p.sourceUpdatedAt.toISOString(),
  })) }));
} catch (error) {
  console.error(`Price fetch failed: ${error instanceof Error ? error.message : 'unknown error'}`);
  process.exitCode = 1;
}
