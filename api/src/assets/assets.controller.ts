import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';
import { CurrentUser, type AuthUser } from '../auth/current-user.js';
import { Feature } from '../common/features.js';
import { RequireFeature } from '../entitlements/require-feature.js';
import { BankDepositInput, CryptoQuoteInput, CryptoTradeInput } from './asset.dto.js';
import { AssetsService } from './assets.service.js';

class PortfolioParam {
  @IsUUID() id: string;
}
class RecordParam extends PortfolioParam {
  @IsUUID() recordId: string;
}

@ApiTags('banking')
@ApiBearerAuth()
@RequireFeature(Feature.PortfolioBanking)
@Controller()
export class BankingController {
  constructor(private readonly assets: AssetsService) {}
  @Get('banks') banks() {
    return this.assets.banks();
  }
  @Get('portfolios/:id/deposits') list(@CurrentUser() u: AuthUser, @Param() p: PortfolioParam) {
    return this.assets.deposits(u.id, p.id);
  }
  @Post('portfolios/:id/deposits') create(
    @CurrentUser() u: AuthUser,
    @Param() p: PortfolioParam,
    @Body() b: BankDepositInput,
  ) {
    return this.assets.saveDeposit(u.id, p.id, b);
  }
  @Put('portfolios/:id/deposits/:recordId') update(
    @CurrentUser() u: AuthUser,
    @Param() p: RecordParam,
    @Body() b: BankDepositInput,
  ) {
    return this.assets.saveDeposit(u.id, p.id, b, p.recordId);
  }
  @Delete('portfolios/:id/deposits/:recordId')
  @HttpCode(204)
  remove(@CurrentUser() u: AuthUser, @Param() p: RecordParam) {
    return this.assets.removeDeposit(u.id, p.id, p.recordId);
  }
}

@ApiTags('crypto')
@ApiBearerAuth()
@RequireFeature(Feature.PortfolioCrypto)
@Controller('portfolios/:id/crypto')
export class CryptoController {
  constructor(private readonly assets: AssetsService) {}
  @Get() get(@CurrentUser() u: AuthUser, @Param() p: PortfolioParam) {
    return this.assets.crypto(u.id, p.id);
  }
  @Post('trades') create(
    @CurrentUser() u: AuthUser,
    @Param() p: PortfolioParam,
    @Body() b: CryptoTradeInput,
  ) {
    return this.assets.saveTrade(u.id, p.id, b);
  }
  @Put('trades/:recordId') update(
    @CurrentUser() u: AuthUser,
    @Param() p: RecordParam,
    @Body() b: CryptoTradeInput,
  ) {
    return this.assets.saveTrade(u.id, p.id, b, p.recordId);
  }
  @Delete('trades/:recordId')
  @HttpCode(204)
  remove(@CurrentUser() u: AuthUser, @Param() p: RecordParam) {
    return this.assets.removeTrade(u.id, p.id, p.recordId);
  }
  @Post('quotes') quote(@CurrentUser() u: AuthUser, @Param() p: PortfolioParam, @Body() b: CryptoQuoteInput) {
    return this.assets.saveQuote(u.id, p.id, b);
  }
  @Delete('quotes/:recordId')
  @HttpCode(204)
  removeQuote(@CurrentUser() u: AuthUser, @Param() p: RecordParam) {
    return this.assets.removeQuote(u.id, p.id, p.recordId);
  }
}
