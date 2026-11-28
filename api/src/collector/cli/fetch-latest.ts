// Phase 0 check: fetch the current SJC bar price once from the configured source and print it.
// No database or Redis needed. Usage: npm run price:fetch
import { BtmcAdapter } from '../adapters/btmc.adapter.js';
import { luongPriceToChi } from '../../common/units.js';

const adapter = new BtmcAdapter();
try {
  const points = await adapter.fetchLatest();
  for (const p of points) {
    console.log(
      JSON.stringify(
        {
          source: adapter.source,
          productCode: p.productCode,
          buyPricePerLuong: p.buyPrice.toString(),
          sellPricePerLuong: p.sellPrice.toString(),
          buyPricePerChi: luongPriceToChi(p.buyPrice).toString(),
          sellPricePerChi: luongPriceToChi(p.sellPrice).toString(),
          sourceUpdatedAtUtc: p.sourceUpdatedAt.toISOString(),
        },
        null,
        2,
      ),
    );
  }
} catch (e) {
  console.error(`Fetch failed: ${e instanceof Error ? e.message : 'unknown error'}`);
  process.exitCode = 1;
}
