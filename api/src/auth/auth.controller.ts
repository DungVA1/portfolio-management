import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Patch, Post, Req, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { ENV } from '../config/env.module.js';
import type { Env } from '../config/env.js';
import { durationToMs } from '../common/duration.js';
import { AppException, ErrorCode } from '../common/errors.js';
import { entitlementsDto } from '../entitlements/entitlements-response.js';
import { AuthRateLimit } from '../common/throttle.js';
import { ChangePasswordDto, CredentialsDto, UpdateProfileDto } from './auth.dto.js';
import { AuthService, type AuthResult } from './auth.service.js';
import { sessionUserDto } from './auth-response.js';
import { CurrentUser, type AuthUser } from './current-user.js';
import { Public } from './public.decorator.js';

export const REFRESH_COOKIE = 'refresh_token';
export const REFRESH_COOKIE_PATH = '/api/v1/auth';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  @Public()
  @AuthRateLimit()
  @Post('register')
  async register(@Body() body: CredentialsDto, @Res({ passthrough: true }) res: Response) {
    return this.respond(res, await this.auth.register(body));
  }

  @Public()
  @AuthRateLimit()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(@Body() body: CredentialsDto, @Res({ passthrough: true }) res: Response) {
    return this.respond(res, await this.auth.login(body));
  }

  @Public()
  @AuthRateLimit()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    this.assertTrustedOrigin(req);
    try {
      return this.respond(res, await this.auth.refresh(readCookie(req)));
    } catch (e) {
      this.clearCookie(res);
      throw e;
    }
  }

  @Public()
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    this.assertTrustedOrigin(req);
    await this.auth.logout(readCookie(req));
    this.clearCookie(res);
  }

  @ApiBearerAuth()
  @Get('me')
  async me(@CurrentUser() user: AuthUser) {
    const result = await this.auth.me(user.id);
    return {
      ...sessionUserDto(result),
      entitlements: entitlementsDto(result.entitlements),
    };
  }

  @ApiBearerAuth()
  @Patch('me')
  async updateMe(@CurrentUser() user: AuthUser, @Body() body: UpdateProfileDto) {
    return sessionUserDto(await this.auth.updateProfile(user.id, body.name));
  }

  /** Bearer + refresh cookie: the response carries a new refresh cookie for this device. */
  @ApiBearerAuth()
  @AuthRateLimit()
  @Post('change-password')
  @HttpCode(HttpStatus.OK)
  async changePassword(@CurrentUser() user: AuthUser, @Body() body: ChangePasswordDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    this.assertTrustedOrigin(req);
    return this.respond(res, await this.auth.changePassword(user.id, body));
  }

  private respond(res: Response, result: AuthResult) {
    res.cookie(REFRESH_COOKIE, result.refreshToken, {
      httpOnly: true,
      secure: this.env.NODE_ENV === 'production', // browsers treat http://localhost specially in development
      sameSite: 'lax',
      path: REFRESH_COOKIE_PATH,
      maxAge: durationToMs(this.env.JWT_REFRESH_TTL),
    });
    res.setHeader('Cache-Control', 'no-store');
    return { accessToken: result.accessToken, user: sessionUserDto(result.user) };
  }

  private clearCookie(res: Response) {
    res.clearCookie(REFRESH_COOKIE, { path: REFRESH_COOKIE_PATH, httpOnly: true, sameSite: 'lax', secure: this.env.NODE_ENV === 'production' });
  }

  /** Cookie-authenticated endpoints: reject browser requests from other origins (defence in depth). */
  private assertTrustedOrigin(req: Request) {
    const origin = req.headers.origin;
    if (origin && origin !== new URL(this.env.WEB_ORIGIN).origin) {
      throw new AppException(HttpStatus.FORBIDDEN, ErrorCode.Forbidden, 'Origin not allowed');
    }
  }
}

function readCookie(req: Request): string | undefined {
  const cookies = req.cookies as Record<string, unknown> | undefined;
  const v = cookies?.[REFRESH_COOKIE];
  return typeof v === 'string' && v.length > 0 ? v : undefined;
}
