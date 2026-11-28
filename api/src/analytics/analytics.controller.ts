import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser, type AuthUser } from '../auth/current-user.js';
import { Feature } from '../common/features.js';
import { IdParamDto } from '../common/dto.js';
import { RequireFeature } from '../entitlements/require-feature.js';
import { TimelineQueryDto } from './analytics.dto.js';
import { AnalyticsService } from './analytics.service.js';

@ApiTags('analytics')
@ApiBearerAuth()
@RequireFeature(Feature.AnalyticsBasic)
@Controller()
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Get('portfolios/:id/summary')
  summary(@CurrentUser() user: AuthUser, @Param() { id }: IdParamDto) {
    return this.analytics.summary(user.id, id);
  }

  @Get('portfolios/:id/timeline')
  timeline(@CurrentUser() user: AuthUser, @Param() { id }: IdParamDto, @Query() q: TimelineQueryDto) {
    return this.analytics.timeline(user.id, id, q.range);
  }

  @Get('summary')
  total(@CurrentUser() user: AuthUser) {
    return this.analytics.total(user.id);
  }
}
