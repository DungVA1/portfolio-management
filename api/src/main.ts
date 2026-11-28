import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { configureApp } from './bootstrap.js';
import { loadEnv } from './config/env.js';

// Validate configuration first: exits with code 1 and a readable message on invalid config.
const env = loadEnv();

const app = await NestFactory.create<NestExpressApplication>(AppModule.register(env), { bufferLogs: false });
configureApp(app, env);
await app.listen(env.PORT, '0.0.0.0');
new Logger('Bootstrap').log(`API listening on port ${env.PORT} (${env.NODE_ENV})`);
