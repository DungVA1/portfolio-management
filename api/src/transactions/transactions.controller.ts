import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { CurrentUser, type AuthUser } from '../auth/current-user.js';
import { uuidParam } from '../common/schemas.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import {
  createTransactionSchema,
  updateTransactionSchema,
  type CreateTransactionInput,
  type UpdateTransactionInput,
} from './transaction.schemas.js';
import { TransactionsService } from './transactions.service.js';

const idPipe = new ZodValidationPipe(uuidParam);
const jsonSchema = (s: z.ZodType) => ({ schema: z.toJSONSchema(s, { io: 'input', unrepresentable: 'any' }) as Record<string, unknown> });

@ApiTags('transactions')
@ApiBearerAuth()
@Controller()
export class TransactionsController {
  constructor(private readonly transactions: TransactionsService) {}

  @Get('portfolios/:id/transactions')
  list(@CurrentUser() user: AuthUser, @Param('id', idPipe) portfolioId: string) {
    return this.transactions.list(user.id, portfolioId);
  }

  @Post('portfolios/:id/transactions')
  @ApiBody(jsonSchema(createTransactionSchema))
  create(
    @CurrentUser() user: AuthUser,
    @Param('id', idPipe) portfolioId: string,
    @Body(new ZodValidationPipe(createTransactionSchema)) body: CreateTransactionInput,
  ) {
    return this.transactions.create(user.id, portfolioId, body);
  }

  @Patch('transactions/:id')
  @ApiBody(jsonSchema(updateTransactionSchema))
  update(@CurrentUser() user: AuthUser, @Param('id', idPipe) id: string, @Body(new ZodValidationPipe(updateTransactionSchema)) body: UpdateTransactionInput) {
    return this.transactions.update(user.id, id, body);
  }

  @Delete('transactions/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@CurrentUser() user: AuthUser, @Param('id', idPipe) id: string): Promise<void> {
    await this.transactions.remove(user.id, id);
  }
}
