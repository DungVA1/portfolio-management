import { HttpStatus, Injectable } from '@nestjs/common';
import { AppException, ErrorCode, unauthorized } from '../common/errors.js';
import { EntitlementsService } from '../entitlements/entitlements.service.js';
import { Prisma } from '../generated/prisma/client.js';
import { toPublicUser, UsersService, type PublicUser } from '../users/users.service.js';
import type { CredentialsDto as Credentials } from './auth.dto.js';
import { LoginLimiter } from './login-limiter.service.js';
import { dummyPasswordHash, hashPassword, verifyPassword } from './password.js';
import { TokensService } from './tokens.service.js';

export type AuthResult = { accessToken: string; expiresIn: number; user: PublicUser; refreshToken: string };

const invalidCredentials = () => new AppException(HttpStatus.UNAUTHORIZED, ErrorCode.InvalidCredentials, 'Invalid email or password');
const invalidRefresh = () => new AppException(HttpStatus.UNAUTHORIZED, ErrorCode.InvalidRefreshToken, 'Session expired, please log in again');

@Injectable()
export class AuthService {
  constructor(
    private readonly users: UsersService,
    private readonly tokens: TokensService,
    private readonly loginLimiter: LoginLimiter,
    private readonly entitlements: EntitlementsService,
  ) {}

  async register({ email, password }: Credentials): Promise<AuthResult> {
    const passwordHash = await hashPassword(password);
    try {
      const user = await this.users.createWithDefaultPortfolio(email, passwordHash);
      return this.session(toPublicUser(user));
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        throw new AppException(HttpStatus.CONFLICT, ErrorCode.EmailTaken, 'An account with this email already exists');
      }
      throw e;
    }
  }

  async login({ email, password }: Credentials): Promise<AuthResult> {
    await this.loginLimiter.hit(email);
    const user = await this.users.findByEmail(email);
    // always run one argon2 verify so unknown emails take as long as wrong passwords
    const ok = await verifyPassword(user?.passwordHash ?? (await dummyPasswordHash()), password);
    if (!user || !ok) throw invalidCredentials();
    return this.session(toPublicUser(user));
  }

  async refresh(raw: string | undefined): Promise<AuthResult> {
    if (!raw) throw invalidRefresh();
    const rotated = await this.tokens.rotate(raw);
    if (!rotated) throw invalidRefresh();
    const user = await this.users.findPublic(rotated.userId);
    if (!user) throw invalidRefresh();
    return {
      accessToken: await this.tokens.signAccess(user.id),
      expiresIn: Math.floor(this.tokens.accessTtlMs / 1000),
      user,
      refreshToken: rotated.refreshToken,
    };
  }

  async logout(raw: string | undefined): Promise<void> {
    if (raw) await this.tokens.revoke(raw);
  }

  async me(userId: string) {
    const user = await this.users.findPublic(userId);
    if (!user) throw unauthorized();
    return { ...user, entitlements: await this.entitlements.forUser(userId) };
  }

  private async session(user: PublicUser): Promise<AuthResult> {
    return {
      accessToken: await this.tokens.signAccess(user.id),
      expiresIn: Math.floor(this.tokens.accessTtlMs / 1000),
      user,
      refreshToken: await this.tokens.issueRefresh(user.id),
    };
  }
}
