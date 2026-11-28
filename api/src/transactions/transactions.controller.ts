import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser, type AuthUser } from '../auth/current-user.js';
import { IdParamDto } from '../common/dto.js';
import { NonEmptyBodyPipe } from '../common/validation.js';
import { CreateTransactionDto, UpdateTransactionDto } from './transaction.dto.js';
import { TransactionsService } from './transactions.service.js';

@ApiTags('transactions')
@ApiBearerAuth()
@Controller()
export class TransactionsController {
  constructor(private readonly transactions: TransactionsService) {}

  @Get('portfolios/:id/transactions')
  list(@CurrentUser() user: AuthUser, @Param() { id: portfolioId }: IdParamDto) {
    return this.transactions.list(user.id, portfolioId);
  }

  @Post('portfolios/:id/transactions')
  create(@CurrentUser() user: AuthUser, @Param() { id: portfolioId }: IdParamDto, @Body() body: CreateTransactionDto) {
    return this.transactions.create(user.id, portfolioId, body);
  }

  @Patch('transactions/:id')
  update(@CurrentUser() user: AuthUser, @Param() { id }: IdParamDto, @Body(NonEmptyBodyPipe) body: UpdateTransactionDto) {
    return this.transactions.update(user.id, id, body);
  }

  @Delete('transactions/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@CurrentUser() user: AuthUser, @Param() { id }: IdParamDto): Promise<void> {
    await this.transactions.remove(user.id, id);
  }
}
