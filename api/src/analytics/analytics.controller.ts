import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiQuery, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { CurrentUser, type AuthUser } from '../auth/current-user.js';
import { Feature } from '../common/features.js';
import { uuidParam } from '../common/schemas.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { RequireFeature } from '../entitlements/require-feature.js';
import { PRICE_RANGES } from '../prices/price-range.js';
import { AnalyticsService } from './analytics.service.js';

const idPipe = new ZodValidationPipe(uuidParam);
const timelineQuery = z.object({ range: z.enum(PRICE_RANGES).default('30d') }).strict();

@ApiTags('analytics')
@ApiBearerAuth()
@RequireFeature(Feature.AnalyticsBasic)
@Controller()
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Get('portfolios/:id/summary')
  summary(@CurrentUser() user: AuthUser, @Param('id', idPipe) id: string) {
    return this.analytics.summary(user.id, id);
  }

  @Get('portfolios/:id/timeline')
  @ApiQuery({ name: 'range', required: false, enum: PRICE_RANGES })
  timeline(@CurrentUser() user: AuthUser, @Param('id', idPipe) id: string, @Query(new ZodValidationPipe(timelineQuery)) q: z.output<typeof timelineQuery>) {
    return this.analytics.timeline(user.id, id, q.range);
  }

  @Get('summary')
  total(@CurrentUser() user: AuthUser) {
    return this.analytics.total(user.id);
  }
}
