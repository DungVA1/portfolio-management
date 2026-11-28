import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Redis } from 'ioredis';
import request from 'supertest';
import { AppModule } from '../../src/app.module.js';
import { configureApp } from '../../src/bootstrap.js';
import type { Env } from '../../src/config/env.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import { redisOptionsFromUrl } from '../../src/redis/redis-url.js';
import { testEnv } from './test-env.js';

export const ORIGIN = 'http://localhost:3000';

export async function createTestApp(overrides: Record<string, string> = {}) {
  const env: Env = testEnv(overrides);
  const redis = new Redis(redisOptionsFromUrl(env.REDIS_URL));
  if (!env.REDIS_URL.endsWith('/15')) throw new Error('Refusing to flush a non-test Redis database');
  await redis.flushdb();
  const moduleRef = await Test.createTestingModule({ imports: [AppModule.register(env, { collector: false })] }).compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
  configureApp(app, env);
  await app.init();
  const prisma = app.get(PrismaService);
  return {
    app,
    env,
    prisma,
    redis,
    http: () => request(app.getHttpServer()),
    async close() {
      await app.close();
      await redis.quit();
    },
  };
}

export type TestApp = Awaited<ReturnType<typeof createTestApp>>;

let counter = 0;
export async function registerUser(t: TestApp) {
  const email = `user${Date.now()}${++counter}@example.test`;
  const res = await t.http().post('/api/v1/auth/register').set('Origin', ORIGIN).send({ email, password: 'correct-horse-battery' }).expect(201);
  const cookie = (res.headers['set-cookie'] as unknown as string[]).find((c) => c.startsWith('refresh_token='))!;
  const token = res.body.accessToken as string;
  const portfolios = await t.http().get('/api/v1/portfolios').set('Authorization', `Bearer ${token}`).expect(200);
  return { email, token, cookie: cookie.split(';')[0]!, portfolioId: portfolios.body[0].id as string, auth: `Bearer ${token}` };
}

export async function seedPrice(t: TestApp, buy = 129_500_000, sell = 136_000_000, at = new Date(Date.now() - 3_600_000)) {
  await t.prisma.goldPrice.create({ data: { source: 'btmc', productCode: 'SJC_1L', buyPrice: buy, sellPrice: sell, sourceUpdatedAt: at } });
  await t.redis.flushdb();
}
