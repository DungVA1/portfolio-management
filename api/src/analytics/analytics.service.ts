import { Injectable } from '@nestjs/common';
import { depositProjection } from '../assets/calculations.js';
import { dec, money, ZERO } from '../common/decimal.js';
import { notFound } from '../common/errors.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { rangeStart, type PriceRange } from '../prices/price-range.js';
import { PricesService, type ProductCode } from '../prices/prices.service.js';
import { toLedger } from '../transactions/transactions.service.js';
import { replay } from './cost-basis.js';
import { buildMarkers, type TimelineMarker } from './timeline.js';
import { valuePosition, type CurrentPrice, type Valuation } from './valuation.js';

const PRODUCT: ProductCode = 'SJC_1L';

export type PortfolioSummary = Pick<
  Valuation,
  | 'quantity'
  | 'averageCostPerChi'
  | 'costBasis'
  | 'valueAtBuyPrice'
  | 'unrealisedPnlAtBuyPrice'
  | 'unrealisedPnlPctAtBuyPrice'
> & {
  name: string;
  transactionCount: number;
  price: Pick<NonNullable<Valuation['price']>, 'buyPricePerChi' | 'sourceUpdatedAt' | 'stale'> | null;
};

type OverviewBase = { id: string; name: string; transactionCount: number };
export type PortfolioOverview = OverviewBase &
  (
    | {
        assetType: 'GOLD';
        quantity: { chi: string };
        valueAtBuyPrice: string | null;
        price: { stale: boolean } | null;
      }
    | { assetType: 'CRYPTO'; coinsHeld: number; totalValue: string | null }
    | { assetType: 'BANKING'; totals: { currency: string; principal: string; maturityAmount: string }[] }
  );

export type TimelineDto = {
  markers: TimelineMarker[];
  prices: { t: string; buyPrice: string; sellPrice: string }[];
  previousPrice: { t: string; buyPrice: string; sellPrice: string } | null;
};

type PortfolioWithTx = Pick<
  Awaited<ReturnType<AnalyticsService['loadPortfolios']>>[number],
  'name' | 'transactions'
>;

/** UI read models. Ledger state and alternate valuations stay inside the service. */
@Injectable()
export class AnalyticsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly prices: PricesService,
  ) {}

  async summary(userId: string, portfolioId: string): Promise<PortfolioSummary> {
    const [portfolio] = await this.loadPortfolios(userId, portfolioId);
    if (!portfolio) throw notFound('Portfolio');
    return this.summarise(portfolio, await this.prices.currentPrice(PRODUCT));
  }

  async timeline(
    userId: string,
    portfolioId: string,
    range: PriceRange,
    now = new Date(),
  ): Promise<TimelineDto> {
    const [portfolio] = await this.loadPortfolios(userId, portfolioId);
    if (!portfolio) throw notFound('Portfolio');
    const markers = buildMarkers(portfolio.transactions.map(toLedger), rangeStart(range, now));
    const history = await this.prices.history(PRODUCT, range, now);
    return { markers, prices: history.points, previousPrice: history.previousPoint };
  }

  async total(userId: string): Promise<{ portfolios: PortfolioOverview[] }> {
    const portfolios = await this.prisma.portfolio.findMany({
      where: { userId },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        name: true,
        assetType: true,
        _count: { select: { transactions: true, cryptoTrades: true, deposits: true } },
        transactions: true,
        cryptoTrades: { select: { coinKey: true, type: true, quantity: true } },
        cryptoQuotes: {
          where: { observedAt: { lte: new Date() } },
          orderBy: { observedAt: 'desc' },
          distinct: ['coinKey'],
          select: { coinKey: true, price: true },
        },
        deposits: {
          select: {
            currency: true,
            principal: true,
            annualRate: true,
            depositDate: true,
            maturityDate: true,
          },
        },
      },
    });
    const price = portfolios.some((p) => p.assetType === 'GOLD')
      ? await this.prices.currentPrice(PRODUCT)
      : null;
    return {
      portfolios: portfolios.map((p): PortfolioOverview => {
        const base = {
          id: p.id,
          name: p.name,
          transactionCount: p._count.transactions + p._count.cryptoTrades + p._count.deposits,
        };
        if (p.assetType === 'CRYPTO') {
          const holdings = new Map<string, ReturnType<typeof dec>>();
          for (const trade of p.cryptoTrades) {
            const amount = dec(trade.quantity);
            holdings.set(
              trade.coinKey,
              (holdings.get(trade.coinKey) ?? ZERO).plus(trade.type === 'BUY' ? amount : amount.negated()),
            );
          }
          const held = [...holdings.entries()].filter(([, quantity]) => quantity.gt(0));
          const quotes = new Map(p.cryptoQuotes.map((quote) => [quote.coinKey, quote.price]));
          // Match the detail view: round each coin once, and keep missing valuations unavailable.
          const totalValue = held.some(([key]) => !quotes.has(key))
            ? null
            : money(
                held.reduce(
                  (total, [key, quantity]) => total.plus(money(quantity.mul(dec(quotes.get(key)!)))),
                  ZERO,
                ),
              );
          return { ...base, assetType: 'CRYPTO', coinsHeld: held.length, totalValue };
        }
        if (p.assetType === 'BANKING') {
          const currencies = [...new Set(p.deposits.map((d) => d.currency))].sort();
          if (!currencies.length) currencies.push('VND');
          return {
            ...base,
            assetType: 'BANKING',
            totals: currencies.map((currency) => {
              const deposits = p.deposits.filter((d) => d.currency === currency);
              return {
                currency,
                principal: deposits.reduce((total, d) => total.plus(d.principal), ZERO).toFixed(4),
                maturityAmount: deposits
                  .reduce((total, d) => total.plus(depositProjection(d).maturityAmount), ZERO)
                  .toFixed(4),
              };
            }),
          };
        }
        const summary = this.summarise(p, price);
        return {
          ...base,
          assetType: 'GOLD',
          quantity: { chi: summary.quantity.chi },
          valueAtBuyPrice: summary.valueAtBuyPrice,
          price: summary.price ? { stale: summary.price.stale } : null,
        };
      }),
    };
  }

  private summarise(p: PortfolioWithTx, price: CurrentPrice | null): PortfolioSummary {
    const { position } = replay(p.transactions.map(toLedger));
    const valuation = valuePosition(position, price);
    return {
      name: p.name,
      transactionCount: p.transactions.length,
      quantity: valuation.quantity,
      averageCostPerChi: valuation.averageCostPerChi,
      costBasis: valuation.costBasis,
      valueAtBuyPrice: valuation.valueAtBuyPrice,
      unrealisedPnlAtBuyPrice: valuation.unrealisedPnlAtBuyPrice,
      unrealisedPnlPctAtBuyPrice: valuation.unrealisedPnlPctAtBuyPrice,
      price: valuation.price
        ? {
            buyPricePerChi: valuation.price.buyPricePerChi,
            sourceUpdatedAt: valuation.price.sourceUpdatedAt,
            stale: valuation.price.stale,
          }
        : null,
    };
  }

  private loadPortfolios(userId: string, portfolioId?: string) {
    return this.prisma.portfolio.findMany({
      where: { userId, assetType: 'GOLD', ...(portfolioId ? { id: portfolioId } : {}) },
      orderBy: { createdAt: 'asc' },
      include: { transactions: true },
    });
  }
}
