import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn } from 'class-validator';
import { IsOptionalDefined } from '../common/validation.js';
import { PRICE_RANGES, type PriceRange } from '../prices/price-range.js';

export class TimelineQueryDto {
  @ApiPropertyOptional({ enum: PRICE_RANGES, default: '30d' })
  @IsOptionalDefined()
  @IsIn(PRICE_RANGES, { message: `must be one of ${PRICE_RANGES.join(', ')}` })
  range: PriceRange = '30d';
}
