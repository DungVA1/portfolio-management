import { createHmac, randomBytes } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ENV } from '../config/env.module.js';
import type { Env } from '../config/env.js';
import { durationToMs } from '../common/duration.js';
import { PrismaService } from '../prisma/prisma.service.js';

type AccessPayload = { sub: string; typ: 'access' };

/** A token rotated less than this long ago is rejected without treating it as theft. */
export const ROTATION_GRACE_MS = 30_000;

/**
 * Access tokens: short-lived JWT (HS256, JWT_ACCESS_SECRET).
 * Refresh tokens: opaque random values; only an HMAC-SHA256 (keyed with JWT_REFRESH_SECRET) is stored.
 * Rotated on every use; reuse of a rotated token revokes all of the user's refresh tokens.
 */
@Injectable()
export class TokensService {
  private readonly logger = new Logger(TokensService.name);
  readonly accessTtlMs: number;
  readonly refreshTtlMs: number;

  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {
    this.accessTtlMs = durationToMs(env.JWT_ACCESS_TTL);
    this.refreshTtlMs = durationToMs(env.JWT_REFRESH_TTL);
  }

  signAccess(userId: string): Promise<string> {
    return this.jwt.signAsync({ sub: userId, typ: 'access' } satisfies AccessPayload, {
      secret: this.env.JWT_ACCESS_SECRET,
      algorithm: 'HS256',
      expiresIn: Math.floor(this.accessTtlMs / 1000),
    });
  }

  async verifyAccess(token: string): Promise<string | null> {
    try {
      const p = await this.jwt.verifyAsync<AccessPayload>(token, { secret: this.env.JWT_ACCESS_SECRET, algorithms: ['HS256'] });
      return p.typ === 'access' && typeof p.sub === 'string' ? p.sub : null;
    } catch {
      return null;
    }
  }

  async issueRefresh(userId: string): Promise<string> {
    const raw = randomBytes(32).toString('base64url');
    await this.prisma.refreshToken.create({
      data: { userId, tokenHash: this.hash(raw), expiresAt: new Date(Date.now() + this.refreshTtlMs) },
    });
    return raw;
  }

  /** Returns the user id and a new refresh token, or null when the token is not usable. */
  async rotate(raw: string): Promise<{ userId: string; refreshToken: string } | null> {
    const row = await this.prisma.refreshToken.findUnique({ where: { tokenHash: this.hash(raw) } });
    if (!row) return null;
    if (row.revokedAt) {
      // Two tabs refreshing at the same moment send the same cookie: reject the loser quietly.
      if (Date.now() - row.revokedAt.getTime() < ROTATION_GRACE_MS) return null;
      this.logger.warn('Refresh token reuse detected; revoking all sessions of the user');
      await this.revokeAll(row.userId);
      return null;
    }
    if (row.expiresAt.getTime() <= Date.now()) return null;
    // only one concurrent request can win the rotation
    const { count } = await this.prisma.refreshToken.updateMany({ where: { id: row.id, revokedAt: null }, data: { revokedAt: new Date() } });
    if (count !== 1) return null;
    return { userId: row.userId, refreshToken: await this.issueRefresh(row.userId) };
  }

  async revoke(raw: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({ where: { tokenHash: this.hash(raw), revokedAt: null }, data: { revokedAt: new Date() } });
  }

  async revokeAll(userId: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
  }

  private hash(raw: string): string {
    return createHmac('sha256', this.env.JWT_REFRESH_SECRET).update(raw).digest('hex');
  }
}
