import { Controller, Header, HttpCode, HttpStatus, Inject, Post, Req } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import type { Request } from 'express';
import { Public } from '../auth/public.decorator.js';
import { unauthorized } from '../common/errors.js';
import { ENV } from '../config/env.module.js';
import type { Env } from '../config/env.js';
import { hasCollectSecret } from './collect.controller.js';
import { diagnoseBtmc } from './collector-diagnostics.js';

/** Temporary, authenticated network diagnostics from the deployed function's own environment. */
@ApiExcludeController()
@Public()
@Controller('internal/collect')
export class CollectorDiagnosticsController {
  constructor(@Inject(ENV) private readonly env: Env) {}

  @Post('diagnostics')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  diagnose(@Req() req: Request) {
    if (!this.env.COLLECT_SECRET || !hasCollectSecret(req.headers.authorization, this.env.COLLECT_SECRET)) {
      throw unauthorized('Invalid collect secret');
    }
    return diagnoseBtmc();
  }
}
