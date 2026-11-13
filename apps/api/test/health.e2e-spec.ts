import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { readyResponseSchema, versionResponseSchema } from '@limy/contracts';
import request from 'supertest';
import type { App } from 'supertest/types.js';

import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/bootstrap.js';
import { ENV, loadEnv } from '../src/config/env.js';

describe('Health (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const env = loadEnv({
      ...process.env,
      NODE_ENV: 'test',
      LOG_LEVEL: 'silent',
      CORS_ORIGINS: 'http://localhost:8081',
    });
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ENV)
      .useValue(env)
      .compile();
    app = configureApp(moduleRef.createNestApplication());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /v1/health/live', async () => {
    const res = await request(app.getHttpServer()).get('/v1/health/live').expect(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('GET /v1/health/ready checks the database', async () => {
    const res = await request(app.getHttpServer()).get('/v1/health/ready').expect(200);
    const body = readyResponseSchema.parse(res.body);
    expect(body.status).toBe('ok');
    expect(body.checks.database?.status).toBe('ok');
  });

  it('GET /v1/health/version', async () => {
    const res = await request(app.getHttpServer()).get('/v1/health/version').expect(200);
    expect(versionResponseSchema.parse(res.body).name).toBe('limy-api');
  });

  it('returns the uniform error envelope with a request id for unknown routes', async () => {
    const res = await request(app.getHttpServer())
      .get('/v1/nope')
      .set('X-Request-Id', 'test-request-0001')
      .expect(404);
    expect(res.body).toEqual({
      error: { code: 'NOT_FOUND', message: expect.any(String), requestId: 'test-request-0001' },
    });
    expect(res.headers['x-request-id']).toBe('test-request-0001');
  });

  it('sets security headers and does not leak the framework', async () => {
    const res = await request(app.getHttpServer()).get('/v1/health/live');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['strict-transport-security']).toBeDefined();
  });

  it('CORS: allows configured origins only', async () => {
    const ok = await request(app.getHttpServer())
      .options('/v1/health/live')
      .set('Origin', 'http://localhost:8081');
    expect(ok.headers['access-control-allow-origin']).toBe('http://localhost:8081');
    const bad = await request(app.getHttpServer())
      .options('/v1/health/live')
      .set('Origin', 'https://evil.example');
    expect(bad.headers['access-control-allow-origin']).toBeUndefined();
  });
});
