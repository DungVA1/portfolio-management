import { Injectable } from '@nestjs/common';
import { notFound } from '../common/errors.js';
import { Feature } from '../common/features.js';
import { EntitlementsService } from '../entitlements/entitlements.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

export type PortfolioDto = { id: string; name: string; assetType: 'GOLD'; createdAt: string; transactionCount: number };

type Row = { id: string; name: string; assetType: 'GOLD'; createdAt: Date; _count: { transactions: number } };
const select = { id: true, name: true, assetType: true, createdAt: true, _count: { select: { transactions: true } } } as const;
const toDto = (p: Row): PortfolioDto => ({ id: p.id, name: p.name, assetType: p.assetType, createdAt: p.createdAt.toISOString(), transactionCount: p._count.transactions });

/** Every query filters by the authenticated user's id (IDOR protection, PLAN.md section 5). */
@Injectable()
export class PortfoliosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly entitlements: EntitlementsService,
  ) {}

  async list(userId: string): Promise<PortfolioDto[]> {
    const rows = await this.prisma.portfolio.findMany({ where: { userId }, orderBy: { createdAt: 'asc' }, select });
    return rows.map(toDto);
  }

  async get(userId: string, id: string): Promise<PortfolioDto> {
    const row = await this.prisma.portfolio.findFirst({ where: { id, userId }, select });
    if (!row) throw notFound('Portfolio');
    return toDto(row);
  }

  async create(userId: string, input: { name: string; assetType: 'GOLD' }): Promise<PortfolioDto> {
    const count = await this.prisma.portfolio.count({ where: { userId } });
    await this.entitlements.assertWithinLimit(userId, Feature.PortfolioMaxCount, count);
    return toDto(await this.prisma.portfolio.create({ data: { userId, name: input.name, assetType: input.assetType }, select }));
  }
}
