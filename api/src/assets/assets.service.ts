import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { dec } from '../common/decimal.js';
import { notFound } from '../common/errors.js';
import { Feature } from '../common/features.js';
import { EntitlementsService } from '../entitlements/entitlements.service.js';
import type { AssetType, Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { BankDepositInput, CryptoQuoteInput, CryptoTradeInput } from './asset.dto.js';
import {
  calendarDate,
  cryptoPosition,
  cryptoView,
  depositDto,
  invalid,
  maturityDate,
  quoteDto,
  tradeDto,
} from './calculations.js';

type Db = Prisma.TransactionClient;

@Injectable()
export class AssetsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly entitlements: EntitlementsService,
  ) {}

  async banks() {
    return this.prisma.bank.findMany({
      where: { isActive: true },
      select: { code: true, name: true },
      orderBy: { name: 'asc' },
    });
  }

  async deposits(userId: string, id: string) {
    await this.owned(this.prisma, userId, id, 'BANKING');
    return (
      await this.prisma.bankDeposit.findMany({
        where: { portfolioId: id, portfolio: { userId } },
        orderBy: [{ depositDate: 'asc' }, { id: 'asc' }],
      })
    ).map(depositDto);
  }

  async saveDeposit(userId: string, portfolioId: string, input: BankDepositInput, id?: string) {
    const grant = await this.entitlements.grant(userId, Feature.PortfolioMaxTransactions);
    const start = calendarDate(input.depositDate, 'depositDate');
    const end = input.maturityDate
      ? calendarDate(input.maturityDate, 'maturityDate')
      : maturityDate(start, input.termValue, input.termUnit);
    if (end <= start || end.getUTCFullYear() > 2200)
      invalid('maturityDate', 'must be after deposit date and no later than 2200');
    if (dec(input.annualRate).gt(100)) invalid('annualRate', 'must be between 0 and 100');
    if (input.currency === 'OTHER') invalid('currency', 'enter the actual currency code');
    if (input.termUnit === 'MONTHS' && input.termValue > 1200)
      invalid('termValue', 'must be at most 1200 months');
    return this.prisma.$transaction(async (db) => {
      await this.owned(db, userId, portfolioId, 'BANKING', true);
      if (id && !(await db.bankDeposit.count({ where: { id, portfolioId } }))) throw notFound('Deposit');
      if (!id)
        await this.entitlements.assertWithinLimit(
          userId,
          Feature.PortfolioMaxTransactions,
          await db.bankDeposit.count({ where: { portfolioId } }),
          grant,
        );
      const bank = await db.bank.findUnique({ where: { code: input.bankCode } });
      if (!bank?.isActive) invalid('bankCode', 'choose an active bank');
      if (bank.code === 'OTHER' && !input.bankName) invalid('bankName', 'required for Other bank');
      const data = {
        portfolioId,
        label: input.label,
        bankCode: bank.code,
        bankName: bank.code === 'OTHER' ? input.bankName! : bank.name,
        currency: input.currency,
        principal: input.principal,
        annualRate: input.annualRate,
        depositDate: start,
        termValue: input.termValue,
        termUnit: input.termUnit,
        maturityDate: end,
      };
      return depositDto(
        id ? await db.bankDeposit.update({ where: { id }, data }) : await db.bankDeposit.create({ data }),
      );
    });
  }

  async removeDeposit(userId: string, portfolioId: string, id: string) {
    await this.prisma.$transaction(async (db) => {
      await this.owned(db, userId, portfolioId, 'BANKING', true);
      if (!(await db.bankDeposit.deleteMany({ where: { id, portfolioId } })).count) throw notFound('Deposit');
    });
  }

  async crypto(userId: string, id: string) {
    await this.owned(this.prisma, userId, id, 'CRYPTO');
    const [trades, quotes] = await Promise.all([
      this.prisma.cryptoTrade.findMany({
        where: { portfolioId: id, portfolio: { userId } },
        orderBy: [{ occurredAt: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }],
      }),
      this.prisma.cryptoQuote.findMany({
        where: { portfolioId: id, portfolio: { userId } },
        orderBy: { observedAt: 'desc' },
      }),
    ]);
    return { ...cryptoView(trades, quotes), trades: trades.map(tradeDto), quotes: quotes.map(quoteDto) };
  }

  async saveTrade(userId: string, portfolioId: string, input: CryptoTradeInput, id?: string) {
    const grant = await this.entitlements.grant(userId, Feature.PortfolioMaxTransactions);
    return this.prisma.$transaction(async (db) => {
      await this.owned(db, userId, portfolioId, 'CRYPTO', true);
      const existing = await db.cryptoTrade.findMany({ where: { portfolioId } });
      const current = id ? existing.find((t) => t.id === id) : undefined;
      if (id && !current) throw notFound('Trade');
      if (!id)
        await this.entitlements.assertWithinLimit(
          userId,
          Feature.PortfolioMaxTransactions,
          existing.length,
          grant,
        );
      const data = { ...input, portfolioId };
      const next = {
        ...data,
        id: current?.id ?? randomUUID(),
        quantity: dec(input.quantity),
        price: dec(input.price),
        fee: dec(input.fee),
        createdAt: current?.createdAt ?? new Date(),
      };
      this.validateCoins([...existing.filter((t) => t.id !== id), next]);
      return tradeDto(
        id
          ? await db.cryptoTrade.update({ where: { id }, data })
          : await db.cryptoTrade.create({ data: { ...data, id: next.id } }),
      );
    });
  }

  async removeTrade(userId: string, portfolioId: string, id: string) {
    await this.prisma.$transaction(async (db) => {
      await this.owned(db, userId, portfolioId, 'CRYPTO', true);
      const all = await db.cryptoTrade.findMany({ where: { portfolioId } });
      if (!all.some((t) => t.id === id)) throw notFound('Trade');
      this.validateCoins(all.filter((t) => t.id !== id));
      await db.cryptoTrade.delete({ where: { id } });
    });
  }

  async saveQuote(userId: string, portfolioId: string, input: CryptoQuoteInput) {
    return this.prisma.$transaction(async (db) => {
      await this.owned(db, userId, portfolioId, 'CRYPTO', true);
      if (!(await db.cryptoTrade.count({ where: { portfolioId, coinKey: input.coinKey } })))
        invalid('coinKey', 'record a trade for this coin first');
      return quoteDto(
        await db.cryptoQuote.upsert({
          where: {
            portfolioId_coinKey_observedAt: {
              portfolioId,
              coinKey: input.coinKey,
              observedAt: input.observedAt,
            },
          },
          create: { portfolioId, ...input },
          update: { price: input.price },
        }),
      );
    });
  }

  async removeQuote(userId: string, portfolioId: string, id: string) {
    await this.prisma.$transaction(async (db) => {
      await this.owned(db, userId, portfolioId, 'CRYPTO', true);
      if (!(await db.cryptoQuote.deleteMany({ where: { id, portfolioId } })).count) throw notFound('Quote');
    });
  }

  private validateCoins(trades: Parameters<typeof cryptoView>[0]) {
    for (const key of new Set(trades.map((t) => t.coinKey))) {
      const own = trades.filter((t) => t.coinKey === key);
      if (new Set(own.map((t) => t.symbol)).size > 1)
        invalid('symbol', 'use the same symbol for the same coin ID');
      cryptoPosition(own);
    }
  }

  private async owned(db: Db, userId: string, id: string, type: AssetType, lock = false) {
    const p = lock
      ? (
          await db.$queryRaw<
            { assetType: AssetType }[]
          >`SELECT "assetType" FROM "Portfolio" WHERE id = ${id} AND "userId" = ${userId} FOR UPDATE`
        )[0]
      : await db.portfolio.findFirst({ where: { id, userId }, select: { assetType: true } });
    if (!p) throw notFound('Portfolio');
    if (p.assetType !== type) invalid('portfolioId', `requires a ${type} portfolio`);
  }
}
