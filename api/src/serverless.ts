// Vercel Function entry (api/index.js re-exports this). Same app and HTTP pipeline as main.ts,
// but no app.listen(): the platform calls the handler for each request. The Nest app is created
// once per function instance and reused while the instance stays warm.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { configureApp } from './bootstrap.js';
import { loadEnv } from './config/env.js';

type Handler = (req: IncomingMessage, res: ServerResponse) => void;

let handler: Promise<Handler> | undefined;

async function createHandler(): Promise<Handler> {
  const env = loadEnv();
  if (env.COLLECTOR_MODE !== 'http') throw new Error('COLLECTOR_MODE must be "http" on serverless (no long-running BullMQ worker)');
  const app = await NestFactory.create<NestExpressApplication>(AppModule.register(env), { bufferLogs: false });
  configureApp(app, env);
  await app.init();
  return app.getHttpAdapter().getInstance() as Handler;
}

export default async function vercelHandler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  handler ??= createHandler().catch((e: unknown) => {
    handler = undefined; // retry on the next request instead of caching the failure
    throw e;
  });
  (await handler)(req, res);
}
