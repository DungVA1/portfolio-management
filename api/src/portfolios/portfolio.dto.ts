import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsString, Length } from 'class-validator';
import { IsOptionalDefined, Trim } from '../common/validation.js';

export const ASSET_TYPES = ['GOLD', 'CRYPTO', 'BANKING'] as const;
export type AssetTypeCode = (typeof ASSET_TYPES)[number];

export class CreatePortfolioDto {
  @ApiProperty({ minLength: 1, maxLength: 60, example: 'Savings' })
  @Trim()
  @Length(1, 60, { message: 'must be 1 to 60 characters' })
  @IsString({ message: 'must be a string' }) // decorators run bottom-up: type check last
  name: string;

  @ApiPropertyOptional({ enum: ASSET_TYPES, default: 'GOLD' })
  @IsOptionalDefined()
  @IsIn(ASSET_TYPES, { message: `must be one of ${ASSET_TYPES.join(', ')}` })
  assetType: AssetTypeCode = 'GOLD';
}

/** Asset type is fixed at creation; renaming never changes the ledger's interpretation. */
export class UpdatePortfolioDto {
  @ApiProperty({ minLength: 1, maxLength: 60 })
  @Trim()
  @Length(1, 60)
  @IsString()
  name: string;
}
