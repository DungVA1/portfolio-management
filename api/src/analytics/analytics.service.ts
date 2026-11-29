import { Injectable } from '@nestjs/common';
import { money, ZERO, type Dec } from '../common/decimal.js';
import { notFound } from '../common/errors.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { granularityFor, rangeStart, type Granularity, type PriceRange } from '../prices/price-range.js';
import { PricesService, type ProductCode } from '../prices/prices.service.js';
import { toLedger } from '../transactions/transactions.service.js';
import { replay } from './cost-basis.js';
import { buildTimeline, type TimelineMarker, type TimelinePoint } from './timeline.js';
import { rawValuation, valuePosition, type CurrentPrice, type Valuation } from './valuation.js';

const PRODUCT: ProductCode = 'SJC_1L'; // only SJC bars for now (PLAN.md section 14, question 2)

export type PortfolioSummary = Valuation & {
  portfolioId: string;
  name: string;
  assetType: 'GOLD';
  productCode: ProductCode;
  transactionCount: number;
};

export type TimelineDto = {
  portfolioId: string;
  range: PriceRange;
  granularity: Granularity;
  points: TimelinePoint[];
  markers: TimelineMarker[];
  prices: { t: string; buyPrice: string; sellPrice: string }[];
  previousPrice: { t: string; buyPrice: string; sellPrice: string } | null;
};

type PortfolioWithTx = Awaited<ReturnType<AnalyticsService['loadPortfolios']>>[number];

/** Pure read model over portfolios and prices (usable as an LLM tool later, PLAN.md section 13). */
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
    const from = rangeStart(range, now);
    const granularity = granularityFor(range);
    const pricePoints = await this.prices.pointsForTimeline(PRODUCT, from);
    const { points, markers } = buildTimeline(
      portfolio.transactions.map(toLedger),
      pricePoints,
      from,
      granularity,
    );
    const history = await this.prices.history(PRODUCT, range, now);
    return { portfolioId, range, granularity, points, markers, prices: history.points, previousPrice: history.previousPoint };
  }

  async total(userId: string) {
    const portfolios = await this.loadPortfolios(userId);
    const price = await this.prices.currentPrice(PRODUCT);
    const summaries = portfolios.map((p) => this.summarise(p, price));
    // sum unrounded values, round once
    let cost: Dec = ZERO;
    let realised: Dec = ZERO;
    let sell: Dec | null = price ? ZERO : null;
    let buy: Dec | null = price ? ZERO : null;
    for (const p of portfolios) {
      const raw = rawValuation(replay(p.transactions.map(toLedger)).position, price);
      cost = cost.plus(raw.costBasis);
      realised = realised.plus(raw.realisedPnl);
      if (sell && raw.valueAtSellPrice) sell = sell.plus(raw.valueAtSellPrice);
      if (buy && raw.valueAtBuyPrice) buy = buy.plus(raw.valueAtBuyPrice);
    }
    return {
      portfolioCount: await this.prisma.portfolio.count({ where: { userId } }),
      goldPortfolioCount: portfolios.length,
      valueAtSellPrice: sell ? money(sell) : null,
      valueAtBuyPrice: buy ? money(buy) : null,
      spreadValue: sell && buy ? money(sell.minus(buy)) : null,
      costBasis: money(cost),
      realisedPnl: money(realised),
      unrealisedPnlAtSellPrice: sell ? money(sell.minus(cost)) : null,
      unrealisedPnlAtBuyPrice: buy ? money(buy.minus(cost)) : null,
      portfolios: summaries,
    };
  }

  private summarise(p: PortfolioWithTx, price: CurrentPrice | null): PortfolioSummary {
    const { position } = replay(p.transactions.map(toLedger));
    return {
      portfolioId: p.id,
      name: p.name,
      assetType: 'GOLD',
      productCode: PRODUCT,
      transactionCount: p.transactions.length,
      ...valuePosition(position, price),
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
