import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { CurrentUser, type AuthUser } from '../auth/current-user.js';
import { uuidParam } from '../common/schemas.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { PortfoliosService } from './portfolios.service.js';

const createSchema = z.object({ name: z.string().trim().min(1).max(60), assetType: z.enum(['GOLD']).default('GOLD') }).strict();

@ApiTags('portfolios')
@ApiBearerAuth()
@Controller('portfolios')
export class PortfoliosController {
  constructor(private readonly portfolios: PortfoliosService) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.portfolios.list(user.id);
  }

  @Post()
  @ApiBody({ schema: z.toJSONSchema(createSchema, { io: 'input' }) as Record<string, unknown> })
  create(@CurrentUser() user: AuthUser, @Body(new ZodValidationPipe(createSchema)) body: z.output<typeof createSchema>) {
    return this.portfolios.create(user.id, body);
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id', new ZodValidationPipe(uuidParam)) id: string) {
    return this.portfolios.get(user.id, id);
  }
}
