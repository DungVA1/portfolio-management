import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

export const DEFAULT_PORTFOLIO_NAME = 'Gold';

export type PublicUser = { id: string; email: string; name: string | null; type: 'USER' | 'ADMIN'; createdAt: string };

const publicSelect = { id: true, email: true, name: true, type: true, createdAt: true } as const;

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  findByEmail(email: string) {
    return this.prisma.user.findUnique({ where: { email } });
  }

  findById(id: string) {
    return this.prisma.user.findUnique({ where: { id } });
  }

  async findPublic(id: string): Promise<PublicUser | null> {
    const u = await this.prisma.user.findUnique({ where: { id }, select: publicSelect });
    return u ? toPublicUser(u) : null;
  }

  /** Creates the user and the default "Gold" portfolio atomically. */
  createWithDefaultPortfolio(email: string, passwordHash: string) {
    return this.prisma.user.create({
      data: { email, passwordHash, portfolios: { create: { name: DEFAULT_PORTFOLIO_NAME, assetType: 'GOLD' } } },
    });
  }

  /** Only the display name is editable; the email is the login identity and never changes. */
  async updateName(id: string, name: string | null): Promise<PublicUser> {
    return toPublicUser(await this.prisma.user.update({ where: { id }, data: { name }, select: publicSelect }));
  }

  /** New password hash and revocation of every refresh token of the user, atomically. */
  async replacePasswordAndRevokeSessions(id: string, passwordHash: string): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id }, data: { passwordHash } }),
      this.prisma.refreshToken.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } }),
    ]);
  }
}

export function toPublicUser(u: { id: string; email: string; name: string | null; type: 'USER' | 'ADMIN'; createdAt: Date }): PublicUser {
  return { id: u.id, email: u.email, name: u.name, type: u.type, createdAt: u.createdAt.toISOString() };
}
