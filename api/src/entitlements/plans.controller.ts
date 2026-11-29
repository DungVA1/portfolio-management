import { Controller, Get, Header } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Feature } from '../common/features.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { RequireFeature } from './require-feature.js';

@ApiTags('plans')
@ApiBearerAuth()
@Controller('plans')
export class PlansController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @RequireFeature(Feature.AccountPlans)
  @Header('Cache-Control', 'private, no-store')
  list() {
    return this.prisma.plan.findMany({
      where: { isActive: true },
      orderBy: { code: 'asc' },
      select: { code: true, name: true, maxPortfolios: true, maxTransactionsPerPortfolio: true },
    });
  }
}
