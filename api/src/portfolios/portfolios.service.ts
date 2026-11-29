import { Injectable } from '@nestjs/common';
import { notFound } from '../common/errors.js';
import { Feature } from '../common/features.js';
import { EntitlementsService } from '../entitlements/entitlements.service.js';
import type { AssetTypeCode } from './portfolio.dto.js';
import { PrismaService } from '../prisma/prisma.service.js';

export type PortfolioDto = {
  id: string;
  name: string;
  assetType: AssetTypeCode;
  createdAt: string;
  transactionCount: number;
};

type Row = {
  id: string;
  name: string;
  assetType: AssetTypeCode;
  createdAt: Date;
  _count: { transactions: number; cryptoTrades: number; deposits: number };
};
const select = {
  id: true,
  name: true,
  assetType: true,
  createdAt: true,
  _count: { select: { transactions: true, cryptoTrades: true, deposits: true } },
} as const;
const toDto = (p: Row): PortfolioDto => ({
  id: p.id,
  name: p.name,
  assetType: p.assetType,
  createdAt: p.createdAt.toISOString(),
  transactionCount: p._count.transactions + p._count.cryptoTrades + p._count.deposits,
});

/** Every query filters by the authenticated user's id (IDOR protection, PLAN.md section 5). */
@Injectable()
export class PortfoliosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly entitlements: EntitlementsService,
  ) {}

  async list(userId: string): Promise<PortfolioDto[]> {
    const rows = await this.prisma.portfolio.findMany({
      where: { userId },
      orderBy: { createdAt: 'asc' },
      select,
    });
    return rows.map(toDto);
  }

  async get(userId: string, id: string): Promise<PortfolioDto> {
    const row = await this.prisma.portfolio.findFirst({ where: { id, userId }, select });
    if (!row) throw notFound('Portfolio');
    return toDto(row);
  }

  async update(userId: string, id: string, name: string): Promise<PortfolioDto> {
    const result = await this.prisma.portfolio.updateMany({ where: { id, userId }, data: { name } });
    if (!result.count) throw notFound('Portfolio');
    return this.get(userId, id);
  }

  async remove(userId: string, id: string): Promise<void> {
    const result = await this.prisma.portfolio.deleteMany({ where: { id, userId } });
    if (!result.count) throw notFound('Portfolio');
  }

  async create(userId: string, input: { name: string; assetType: AssetTypeCode }): Promise<PortfolioDto> {
    if (input.assetType === 'CRYPTO') await this.entitlements.assertEnabled(userId, Feature.PortfolioCrypto);
    if (input.assetType === 'BANKING')
      await this.entitlements.assertEnabled(userId, Feature.PortfolioBanking);
    const grant = await this.entitlements.grant(userId, Feature.PortfolioMaxCount);
    return this.prisma.$transaction(async (db) => {
      // Serialize creations for one user so simultaneous requests cannot exceed the cap.
      const users = await db.$queryRaw<
        { id: string }[]
      >`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
      if (!users.length) throw notFound('User');
      const count = await db.portfolio.count({ where: { userId } });
      await this.entitlements.assertWithinLimit(userId, Feature.PortfolioMaxCount, count, grant);
      return toDto(
        await db.portfolio.create({ data: { userId, name: input.name, assetType: input.assetType }, select }),
      );
    });
  }
}
