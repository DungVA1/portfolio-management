import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength, ValidateIf } from 'class-validator';
import { UNITS, type UnitCode } from '../common/units.js';
import { IsIsoDateTime, IsOptionalDefined, IsPositiveDecimal, IsSentWith, TransformValue } from '../common/validation.js';

/** Small allowance for clock skew between the browser and the server. */
export const FUTURE_SKEW_MS = 5 * 60_000;
const OCCURRED_AT_RANGE = { earliest: new Date('1990-01-01T00:00:00Z'), maxFutureMs: FUTURE_SKEW_MS };

export const TX_TYPES = ['BUY', 'SELL'] as const;
export type TxTypeCode = (typeof TX_TYPES)[number];

const oneOf = (values: readonly string[]) => ({ message: `must be one of ${values.join(', ')}` });
const decimalDoc = {
  type: String,
  pattern: '^\\d{1,14}(\\.\\d{1,4})?$',
  description: 'Positive decimal, max 4 decimals. A JSON number is also accepted; a string avoids float rounding.',
  example: '1.5',
};
/** Trimmed; empty string and null both mean "no note". */
const NoteTransform = () => TransformValue((v) => (typeof v === 'string' ? v.trim() || null : v));

// Decorators run bottom-up and stop at the first failure (stopAtFirstError): keep the type check last.
export class CreateTransactionDto {
  @ApiProperty({ enum: TX_TYPES })
  @IsIn(TX_TYPES, oneOf(TX_TYPES))
  type: TxTypeCode;

  @ApiProperty(decimalDoc)
  @IsPositiveDecimal(4)
  quantity: string;

  @ApiProperty({ enum: UNITS })
  @IsIn(UNITS, oneOf(UNITS))
  unit: UnitCode;

  @ApiProperty({ ...decimalDoc, description: `Price per priceUnit, VND. ${decimalDoc.description}`, example: '13600000' })
  @IsPositiveDecimal(4)
  price: string;

  @ApiProperty({ enum: UNITS })
  @IsIn(UNITS, oneOf(UNITS))
  priceUnit: UnitCode;

  @ApiProperty({ type: String, format: 'date-time', example: '2026-01-15T09:30:00+07:00' })
  @IsIsoDateTime(OCCURRED_AT_RANGE)
  occurredAt: Date;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 500 })
  @NoteTransform()
  @IsOptional()
  @MaxLength(500, { message: 'must be at most 500 characters' })
  @IsString({ message: 'must be a string' })
  note: string | null = null;
}

/**
 * Every field optional. quantity+unit and price+priceUnit must be sent as pairs, because the
 * stored values are normalised per chi. null is rejected except for note (null clears it).
 * The "at least one field" rule is enforced by NonEmptyBodyPipe in the controller.
 *
 * Deliberately not `PartialType(CreateTransactionDto)`: that copies property initializers
 * (`note = null` would clear the note on every PATCH) and merges in the parent's validators.
 */
export class UpdateTransactionDto {
  @ApiPropertyOptional({ enum: TX_TYPES })
  @IsOptionalDefined()
  @IsIn(TX_TYPES, oneOf(TX_TYPES))
  type?: TxTypeCode;

  @ApiPropertyOptional(decimalDoc)
  @IsOptionalDefined()
  @IsPositiveDecimal(4)
  quantity?: string;

  @ApiPropertyOptional({ enum: UNITS, description: 'Required together with quantity' })
  @ValidateIf((o: UpdateTransactionDto) => o.unit !== undefined || o.quantity !== undefined)
  @IsIn(UNITS, oneOf(UNITS))
  @IsSentWith('quantity')
  unit?: UnitCode;

  @ApiPropertyOptional({ ...decimalDoc, description: `Price per priceUnit, VND. ${decimalDoc.description}` })
  @IsOptionalDefined()
  @IsPositiveDecimal(4)
  price?: string;

  @ApiPropertyOptional({ enum: UNITS, description: 'Required together with price' })
  @ValidateIf((o: UpdateTransactionDto) => o.priceUnit !== undefined || o.price !== undefined)
  @IsIn(UNITS, oneOf(UNITS))
  @IsSentWith('price')
  priceUnit?: UnitCode;

  @ApiPropertyOptional({ type: String, format: 'date-time' })
  @IsOptionalDefined()
  @IsIsoDateTime(OCCURRED_AT_RANGE)
  occurredAt?: Date;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 500, description: 'null or "" clears the note' })
  @NoteTransform()
  @IsOptional()
  @MaxLength(500, { message: 'must be at most 500 characters' })
  @IsString({ message: 'must be a string' })
  note?: string | null;
}
