import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser, type AuthUser } from '../auth/current-user.js';
import { entitlementsDto } from './entitlements-response.js';
import { EntitlementsService } from './entitlements.service.js';

@ApiTags('entitlements')
@ApiBearerAuth()
@Controller('entitlements')
export class EntitlementsController {
  constructor(private readonly entitlements: EntitlementsService) {}

  @Get()
  async get(@CurrentUser() user: AuthUser) {
    return entitlementsDto(await this.entitlements.forUser(user.id));
  }
}
