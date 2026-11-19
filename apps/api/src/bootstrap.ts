import {
  type INestApplication,
  RequestMethod,
  StandardSchemaValidationPipe,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { Logger } from 'nestjs-pino';

import { HttpExceptionFilter } from './common/http-exception.filter.js';
import { countRequests } from './common/metrics.js';
import { ENV, type Env, trustProxySetting } from './config/env.js';

/** Shared HTTP setup for main.ts and e2e tests, so tests exercise the real configuration. */
export function configureApp(app: INestApplication): INestApplication {
  const env = app.get<Env>(ENV);
  const express = app as NestExpressApplication;
  express.useLogger(app.get(Logger));
  express.set('trust proxy', trustProxySetting(env.TRUST_PROXY));
  app.setGlobalPrefix('v1', { exclude: [{ path: '/', method: RequestMethod.GET }] });
  app.use(countRequests);
  app.use(helmet());
  app.use(cookieParser());
  app.enableCors({
    origin: env.CORS_ORIGINS,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowedHeaders: [
      'Authorization',
      'Content-Type',
      'Idempotency-Key',
      'X-Request-Id',
      'X-Limy-Client',
    ],
    exposedHeaders: [
      'X-Request-Id',
      'RateLimit-Limit',
      'RateLimit-Remaining',
      'RateLimit-Reset',
      'Retry-After',
    ],
    maxAge: 600,
  });
  app.useGlobalPipes(
    new StandardSchemaValidationPipe({
      exceptionFactory: (issues) =>
        new UnprocessableEntityException({
          code: 'VALIDATION_FAILED',
          message: issues[0]?.message ?? 'Invalid request',
          issues: issues.map((issue) => ({
            path: issue.path?.map((s) => (typeof s === 'object' ? s.key : s)).join('.') ?? '',
            message: issue.message,
          })),
        }),
    }),
  );
  app.useGlobalFilters(new HttpExceptionFilter());
  app.enableShutdownHooks();
  return app;
}
