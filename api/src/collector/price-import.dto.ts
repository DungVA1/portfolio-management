import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsIn, ValidateNested } from 'class-validator';
import { IsIsoDateTime } from '../common/validation.js';
import { CollectedPriceDto } from './collect.dto.js';

export const PRICE_IMPORT_SOURCES = ['btmc', 'btmc-daily'] as const;
export const PRICE_IMPORT_BATCH_SIZE = 100;

export class ImportedGoldPriceDto extends CollectedPriceDto {
  @IsIn(PRICE_IMPORT_SOURCES)
  source: string;

  @IsIsoDateTime({ earliest: new Date('1990-01-01T00:00:00Z'), maxFutureMs: 10 * 60_000 })
  fetchedAt: Date;
}

export class ImportGoldPricesDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(PRICE_IMPORT_BATCH_SIZE)
  @ValidateNested({ each: true })
  @Type(() => ImportedGoldPriceDto)
  points: ImportedGoldPriceDto[];
}

export type PriceTransferPoint = {
  source: string;
  productCode: string;
  buyPrice: string;
  sellPrice: string;
  sourceUpdatedAt: string;
  fetchedAt: string;
};
