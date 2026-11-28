import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

export const DEFAULT_PORTFOLIO_NAME = 'Gold';

export type PublicUser = { id: string; email: string; createdAt: string };

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  findByEmail(email: string) {
    return this.prisma.user.findUnique({ where: { email } });
  }

  async findPublic(id: string): Promise<PublicUser | null> {
    const u = await this.prisma.user.findUnique({ where: { id }, select: { id: true, email: true, createdAt: true } });
    return u ? toPublicUser(u) : null;
  }

  /** Creates the user and the default "Gold" portfolio atomically. */
  createWithDefaultPortfolio(email: string, passwordHash: string) {
    return this.prisma.user.create({
      data: { email, passwordHash, portfolios: { create: { name: DEFAULT_PORTFOLIO_NAME, assetType: 'GOLD' } } },
    });
  }
}

export function toPublicUser(u: { id: string; email: string; createdAt: Date }): PublicUser {
  return { id: u.id, email: u.email, createdAt: u.createdAt.toISOString() };
}
