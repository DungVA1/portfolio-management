import { Body, Controller, Header, HttpCode, HttpStatus, Inject, Post, Req } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import type { Request } from 'express';
import { Public } from '../auth/public.decorator.js';
import { unauthorized } from '../common/errors.js';
import { ENV } from '../config/env.module.js';
import type { Env } from '../config/env.js';
import { hasCollectSecret } from './collect.controller.js';
import { ImportGoldPricesDto } from './price-import.dto.js';
import { PriceImportService } from './price-import.service.js';

@ApiExcludeController()
@Public()
@Controller('internal/prices')
export class PriceImportController {
  constructor(private readonly importer: PriceImportService, @Inject(ENV) private readonly env: Env) {}

  @Post('import')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  importPrices(@Req() request: Request, @Body() body: ImportGoldPricesDto) {
    if (!this.env.COLLECT_SECRET || !hasCollectSecret(request.headers.authorization, this.env.COLLECT_SECRET)) {
      throw unauthorized('Invalid collect secret');
    }
    return this.importer.importPrices(body);
  }
}
