import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsIn, ValidateNested } from 'class-validator';
import { IsIsoDateTime, IsOptionalDefined, IsPositiveDecimal } from '../common/validation.js';
import { PRODUCTS, type ProductCode } from '../prices/prices.service.js';

export class CollectedPriceDto {
  @IsIn(PRODUCTS)
  productCode: ProductCode;

  /** VND per luong, matching the database and price source adapter. */
  @IsPositiveDecimal(2)
  buyPrice: string;

  @IsPositiveDecimal(2)
  sellPrice: string;

  @IsIsoDateTime({ earliest: new Date('1990-01-01T00:00:00Z'), maxFutureMs: 10 * 60_000 })
  sourceUpdatedAt: Date;
}

export class CollectRequestDto {
  /** Absent: fetch on the API (legacy). Present: validate and store runner-fetched prices. */
  @IsOptionalDefined()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(1)
  @ValidateNested({ each: true })
  @Type(() => CollectedPriceDto)
  points?: CollectedPriceDto[];
}
