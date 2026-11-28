import { Controller, Get, Header, Query } from '@nestjs/common';
import { ApiQuery, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { Public } from '../auth/public.decorator.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { PRICE_RANGES } from './price-range.js';
import { PRODUCTS, PricesService } from './prices.service.js';

const latestQuery = z.object({ product: z.enum(PRODUCTS).default('SJC_1L') }).strict();
const historyQuery = z.object({ product: z.enum(PRODUCTS).default('SJC_1L'), range: z.enum(PRICE_RANGES).default('30d') }).strict();

@ApiTags('prices')
@Public()
@Controller('prices')
export class PricesController {
  constructor(private readonly prices: PricesService) {}

  @Get('latest')
  @ApiQuery({ name: 'product', required: false, enum: PRODUCTS })
  @Header('Cache-Control', 'public, max-age=60')
  latest(@Query(new ZodValidationPipe(latestQuery)) q: z.output<typeof latestQuery>) {
    return this.prices.latest(q.product);
  }

  @Get('history')
  @ApiQuery({ name: 'product', required: false, enum: PRODUCTS })
  @ApiQuery({ name: 'range', required: false, enum: PRICE_RANGES })
  @Header('Cache-Control', 'public, max-age=300')
  history(@Query(new ZodValidationPipe(historyQuery)) q: z.output<typeof historyQuery>) {
    return this.prices.history(q.product, q.range);
  }
}
