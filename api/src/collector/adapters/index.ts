import type { Env } from '../../config/env.js';
import { BtmcAdapter } from './btmc.adapter.js';
import type { PriceSourceAdapter } from './price-source.adapter.js';

/** Adapter registry. Add a class per source and a case here (and to PRICE_SOURCES in config/env.ts). */
export function createPriceSourceAdapter(source: Env['PRICE_SOURCE']): PriceSourceAdapter {
  switch (source) {
    case 'btmc':
      return new BtmcAdapter();
  }
}
