import { HttpStatus } from '@nestjs/common';
import { dec } from '../common/decimal.js';
import { AppException, ErrorCode } from '../common/errors.js';
import type { ImportedGoldPriceDto } from './price-import.dto.js';
import { validatePricePoint } from './price-validation.js';

/** Historical rows are checked independently; today's quote is not their previous price. */
export function validateImportedPrices(points: ImportedGoldPriceDto[]): void {
  const details = points.flatMap((point, index) => validatePricePoint({
    productCode: point.productCode,
    buyPrice: dec(point.buyPrice),
    sellPrice: dec(point.sellPrice),
    sourceUpdatedAt: point.sourceUpdatedAt,
  }, null).map((message) => ({ path: `points.${index}`, message })));
  if (details.length) {
    throw new AppException(HttpStatus.UNPROCESSABLE_ENTITY, ErrorCode.ValidationError, 'Invalid historical price', { details });
  }
}
