import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn } from 'class-validator';
import { IsOptionalDefined } from '../common/validation.js';
import { PRICE_RANGES, type PriceRange } from './price-range.js';
import { PRODUCTS, type ProductCode } from './prices.service.js';

export class LatestPriceQueryDto {
  @ApiPropertyOptional({ enum: PRODUCTS, default: 'SJC_1L' })
  @IsOptionalDefined()
  @IsIn(PRODUCTS, { message: `must be one of ${PRODUCTS.join(', ')}` })
  product: ProductCode = 'SJC_1L';
}

export class PriceHistoryQueryDto extends LatestPriceQueryDto {
  @ApiPropertyOptional({ enum: PRICE_RANGES, default: '30d' })
  @IsOptionalDefined()
  @IsIn(PRICE_RANGES, { message: `must be one of ${PRICE_RANGES.join(', ')}` })
  range: PriceRange = '30d';
}
