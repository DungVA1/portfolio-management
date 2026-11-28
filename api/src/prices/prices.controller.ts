import { Controller, Get, Header, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from '../auth/public.decorator.js';
import { LatestPriceQueryDto, PriceHistoryQueryDto } from './price.dto.js';
import { PricesService } from './prices.service.js';

@ApiTags('prices')
@Public()
@Controller('prices')
export class PricesController {
  constructor(private readonly prices: PricesService) {}

  @Get('latest')
  @Header('Cache-Control', 'public, max-age=60')
  latest(@Query() q: LatestPriceQueryDto) {
    return this.prices.latest(q.product);
  }

  @Get('history')
  @Header('Cache-Control', 'public, max-age=300')
  history(@Query() q: PriceHistoryQueryDto) {
    return this.prices.history(q.product, q.range);
  }
}
