import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { PricesService } from '../prices/prices.service.js';
import type { ImportGoldPricesDto } from './price-import.dto.js';
import { validateImportedPrices } from './price-import.validation.js';

export type PriceImportResult = { received: number; inserted: number; skipped: number };

@Injectable()
export class PriceImportService {
  constructor(private readonly prisma: PrismaService, private readonly prices: PricesService) {}

  async importPrices({ points }: ImportGoldPricesDto): Promise<PriceImportResult> {
    // Validate the entire batch before any write. createMany is one atomic insert statement.
    validateImportedPrices(points);
    const { count } = await this.prisma.goldPrice.createMany({
      data: points.map((point) => ({
        source: point.source, productCode: point.productCode,
        buyPrice: point.buyPrice, sellPrice: point.sellPrice,
        sourceUpdatedAt: point.sourceUpdatedAt, fetchedAt: point.fetchedAt,
      })),
      skipDuplicates: true,
    });
    // Also invalidate on retries where a previous request committed but its response was lost.
    await Promise.all([...new Set(points.map((point) => point.productCode))].map((product) => this.prices.invalidate(product)));
    // An import is not a successful live source check: do not update collector:last-success.
    return { received: points.length, inserted: count, skipped: points.length - count };
  }
}
