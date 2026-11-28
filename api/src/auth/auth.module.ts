import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { UsersModule } from '../users/users.module.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';
import { LoginLimiter } from './login-limiter.service.js';
import { TokensService } from './tokens.service.js';

@Module({
  imports: [JwtModule.register({}), UsersModule], // secrets are passed per call from the typed Env
  controllers: [AuthController],
  providers: [AuthService, TokensService, LoginLimiter, JwtAuthGuard],
  exports: [TokensService, JwtAuthGuard],
})
export class AuthModule {}
