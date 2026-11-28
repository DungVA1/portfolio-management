import { createHash, timingSafeEqual } from 'node:crypto';
import { Body, Controller, HttpCode, HttpStatus, Inject, Post, Req } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import type { Request } from 'express';
import { Public } from '../auth/public.decorator.js';
import { unauthorized } from '../common/errors.js';
import { dec } from '../common/decimal.js';
import { ENV } from '../config/env.module.js';
import type { Env } from '../config/env.js';
import { CollectorService } from './collector.service.js';
import { CollectRequestDto } from './collect.dto.js';

const digest = (s: string) => createHash('sha256').update(s).digest();

/** Constant-time comparison of `Authorization: Bearer <secret>` (hashing first makes the lengths equal). */
export function hasCollectSecret(header: string | undefined, secret: string): boolean {
  const match = /^Bearer (.+)$/.exec(header ?? '');
  return match !== null && timingSafeEqual(digest(match[1]!), digest(secret));
}

/**
 * COLLECTOR_MODE=http: an external scheduler (GitHub Actions) triggers one collection run.
 * Not a user endpoint: no JWT, only the shared COLLECT_SECRET. Idempotent (duplicates are skipped).
 */
@ApiExcludeController()
@Public()
@Controller('internal')
export class CollectController {
  constructor(
    private readonly collector: CollectorService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  @Post('collect')
  @HttpCode(HttpStatus.OK)
  collect(@Req() req: Request, @Body() body: CollectRequestDto) {
    if (!this.env.COLLECT_SECRET || !hasCollectSecret(req.headers.authorization, this.env.COLLECT_SECRET)) throw unauthorized('Invalid collect secret');
    if (body?.points !== undefined) {
      return this.collector.ingest(body.points.map((p) => ({
        productCode: p.productCode,
        buyPrice: dec(p.buyPrice),
        sellPrice: dec(p.sellPrice),
        sourceUpdatedAt: p.sourceUpdatedAt,
      })));
    }
    return this.collector.collectOnce();
  }
}
