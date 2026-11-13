import 'reflect-metadata';

import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';

import { AppModule } from './app.module.js';
import { configureApp } from './bootstrap.js';
import { ENV, type Env } from './config/env.js';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: true });
  app.disable('x-powered-by');
  // Small JSON bodies only: photos go straight to object storage via presigned URLs.
  app.useBodyParser('json', { limit: '1mb' });
  configureApp(app);
  const env = app.get<Env>(ENV);
  await app.listen(env.PORT);
}

await bootstrap();
