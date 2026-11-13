import 'reflect-metadata';

import { existsSync } from 'node:fs';

import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';

import { AppModule } from './app.module.js';
import { configureApp } from './bootstrap.js';
import { ENV, type Env } from './config/env.js';

/**
 * Local development convenience: load apps/api/.env (main.js lives in src/ or dist/, one level down).
 * Variables already set in the environment win; production injects config and ships no .env file.
 */
function loadDotEnv(): void {
  const file = new URL('../.env', import.meta.url);
  if (process.env.NODE_ENV !== 'production' && existsSync(file)) process.loadEnvFile(file);
}

async function bootstrap(): Promise<void> {
  loadDotEnv();
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: true });
  // Small JSON bodies only: photos go straight to object storage via presigned URLs.
  app.useBodyParser('json', { limit: '1mb' });
  app.disable('x-powered-by');
  configureApp(app);
  const env = app.get<Env>(ENV);
  await app.listen(env.PORT);
}

await bootstrap();
