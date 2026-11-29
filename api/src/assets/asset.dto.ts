import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsInt, IsString, Length, Matches, Max, Min } from 'class-validator';
import {
  IsIsoDateTime,
  IsOptionalDefined,
  IsPositiveDecimal,
  TransformValue,
  Trim,
} from '../common/validation.js';

const dateRange = { earliest: new Date('1990-01-01T00:00:00Z'), maxFutureMs: 0 };
const upper = () => TransformValue((v) => (typeof v === 'string' ? v.trim().toUpperCase() : v));
const coin = () => TransformValue((v) => (typeof v === 'string' ? v.trim().toLowerCase() : v));
const DECIMAL = /^\d{1,14}(\.\d{1,4})?$/;

export class CryptoTradeInput {
  @ApiProperty({
    example: 'bitcoin',
    description: 'Stable unique coin identity; include network/contract for tokens.',
  })
  @coin()
  @Matches(/^[a-z0-9][a-z0-9:._/-]{0,99}$/)
  coinKey: string;

  @ApiProperty({ example: 'BTC' })
  @upper()
  @Matches(/^[A-Z0-9][A-Z0-9.-]{0,14}$/)
  symbol: string;

  @ApiProperty({ enum: ['BUY', 'SELL'] })
  @IsIn(['BUY', 'SELL'])
  type: 'BUY' | 'SELL';

  @ApiProperty({ type: String })
  @IsPositiveDecimal(12)
  quantity: string;

  @ApiProperty({ type: String, description: 'VND per coin' })
  @IsPositiveDecimal(8)
  price: string;

  @ApiPropertyOptional({
    type: String,
    default: '0',
    description: 'Total fee in VND, not deducted from coin quantity',
  })
  @TransformValue((v) => (typeof v === 'number' ? String(v) : v))
  @Matches(DECIMAL)
  fee: string = '0';

  @ApiProperty({ type: String, format: 'date-time' })
  @IsIsoDateTime(dateRange)
  occurredAt: Date;
}

export class CryptoQuoteInput {
  @ApiProperty()
  @coin()
  @Matches(/^[a-z0-9][a-z0-9:._/-]{0,99}$/)
  coinKey: string;

  @ApiProperty({ type: String, description: 'Manual price in VND per coin' })
  @IsPositiveDecimal(8)
  price: string;

  @ApiProperty({ type: String, format: 'date-time' })
  @IsIsoDateTime(dateRange)
  observedAt: Date;
}

/** Full replacement for POST and PUT; deposit dates are calendar dates, not timestamps. */
export class BankDepositInput {
  @ApiProperty()
  @Trim()
  @Length(1, 60)
  @IsString()
  label: string;

  @ApiProperty()
  @upper()
  @Matches(/^[A-Z0-9_]{1,30}$/)
  bankCode: string;

  @ApiPropertyOptional({ description: 'Required for OTHER bank' })
  @IsOptionalDefined()
  @Trim()
  @Length(1, 80)
  @IsString()
  bankName?: string;

  @ApiPropertyOptional({ default: 'VND' })
  @upper()
  @Matches(/^[A-Z]{3,10}$/)
  currency: string = 'VND';

  @ApiProperty({ type: String })
  @IsPositiveDecimal(4)
  principal: string;

  @ApiProperty({ type: String, description: 'Required annual percentage, 0 to 100' })
  @TransformValue((v) => (typeof v === 'number' ? String(v) : v))
  @Matches(DECIMAL)
  annualRate: string;

  @ApiProperty({ example: '2026-11-29' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  depositDate: string;

  @ApiProperty()
  @IsInt()
  @Min(1)
  @Max(36500)
  termValue: number;

  @ApiProperty({ enum: ['MONTHS', 'DAYS'] })
  @IsIn(['MONTHS', 'DAYS'])
  termUnit: 'MONTHS' | 'DAYS';

  @ApiPropertyOptional({
    description: 'Override the calculated calendar maturity date to match the contract',
  })
  @IsOptionalDefined()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  maturityDate?: string;
}
