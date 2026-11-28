import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser, type AuthUser } from '../auth/current-user.js';
import { IdParamDto } from '../common/dto.js';
import { CreatePortfolioDto } from './portfolio.dto.js';
import { PortfoliosService } from './portfolios.service.js';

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
  create(@CurrentUser() user: AuthUser, @Body() body: CreatePortfolioDto) {
    return this.portfolios.create(user.id, body);
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param() { id }: IdParamDto) {
    return this.portfolios.get(user.id, id);
  }
}
