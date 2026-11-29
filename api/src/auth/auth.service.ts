import { HttpStatus, Injectable } from '@nestjs/common';
import { AppException, ErrorCode, unauthorized } from '../common/errors.js';
import { validationFailed } from '../common/validation.js';
import { EntitlementsService } from '../entitlements/entitlements.service.js';
import { Prisma } from '../generated/prisma/client.js';
import { toPublicUser, UsersService, type PublicUser } from '../users/users.service.js';
import type { ChangePasswordDto, CredentialsDto as Credentials } from './auth.dto.js';
import { LoginLimiter } from './login-limiter.service.js';
import { dummyPasswordHash, hashPassword, verifyPassword } from './password.js';
import { TokensService } from './tokens.service.js';

export type SessionUser = PublicUser & { plan: { code: string; name: string } };
export type AuthResult = { accessToken: string; expiresIn: number; user: SessionUser; refreshToken: string };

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
      user: await this.withPlan(user),
      refreshToken: rotated.refreshToken,
    };
  }

  async logout(raw: string | undefined): Promise<void> {
    if (raw) await this.tokens.revoke(raw);
  }

  async updateProfile(userId: string, name: string | null): Promise<SessionUser> {
    return this.withPlan(await this.users.updateName(userId, name));
  }

  /**
   * Requires the current password (a stolen access token alone cannot take over the account).
   * Attempts share the per-email login limit. On success every refresh token of the user is revoked
   * (other devices are signed out once their access token expires) and this device gets a new session.
   */
  async changePassword(userId: string, { currentPassword, newPassword }: ChangePasswordDto): Promise<AuthResult> {
    const user = await this.users.findById(userId);
    if (!user) throw unauthorized();
    await this.loginLimiter.hit(user.email);
    if (!(await verifyPassword(user.passwordHash, currentPassword))) {
      throw new AppException(HttpStatus.BAD_REQUEST, ErrorCode.InvalidCurrentPassword, 'Current password is incorrect');
    }
    if (newPassword === currentPassword) {
      throw validationFailed([{ path: 'newPassword', message: 'must be different from the current password' }]);
    }
    await this.users.replacePasswordAndRevokeSessions(user.id, await hashPassword(newPassword));
    return this.session(toPublicUser(user));
  }

  async me(userId: string) {
    const user = await this.users.findPublic(userId);
    if (!user) throw unauthorized();
    const entitlements = await this.entitlements.forUser(userId);
    return { ...user, plan: { code: entitlements.plan, name: entitlements.planName }, entitlements };
  }

  private async withPlan(user: PublicUser): Promise<SessionUser> {
    const entitlements = await this.entitlements.forUser(user.id);
    return { ...user, plan: { code: entitlements.plan, name: entitlements.planName } };
  }

  private async session(user: PublicUser): Promise<AuthResult> {
    const sessionUser = await this.withPlan(user);
    return {
      accessToken: await this.tokens.signAccess(user.id),
      expiresIn: Math.floor(this.tokens.accessTtlMs / 1000),
      user: sessionUser,
      refreshToken: await this.tokens.issueRefresh(user.id),
    };
  }
}
