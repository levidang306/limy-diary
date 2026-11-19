import { ADMIN_CLIENT, CLIENT_HEADER } from '@limy/contracts';

import { createTestApp, type TestContext } from './helpers.js';

let ctx: TestContext;
beforeAll(async () => {
  ctx = await createTestApp();
});
afterAll(async () => {
  await ctx.app.close();
});

/** What a ZAP baseline scan checks first, pinned as tests (SECURITY §11). */
describe('HTTP hardening', () => {
  it('sends security headers and no framework fingerprint', async () => {
    const res = await ctx.http().get('/v1/health/live').expect(200);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('SAMEORIGIN');
    expect(res.headers['strict-transport-security']).toMatch(/max-age=\d+/);
    expect(res.headers['content-security-policy']).toContain("default-src 'self'");
    expect(res.headers['referrer-policy']).toBe('no-referrer');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('allows CORS only for configured origins', async () => {
    const good = await ctx
      .http()
      .options('/v1/auth/login')
      .set('Origin', 'http://localhost:8081')
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', `content-type,${CLIENT_HEADER.toLowerCase()}`);
    expect(good.headers['access-control-allow-origin']).toBe('http://localhost:8081');
    expect(good.headers['access-control-allow-credentials']).toBe('true');
    const evil = await ctx
      .http()
      .options('/v1/admin/auth/login')
      .set('Origin', 'https://evil.example')
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', `content-type,${CLIENT_HEADER.toLowerCase()}`);
    expect(evil.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('returns uniform JSON errors without internals', async () => {
    const res = await ctx.http().get('/v1/no-such-route').expect(404);
    expect(Object.keys(res.body)).toEqual(['error']);
    expect(res.body.error.code).toBe('NOT_FOUND');
    const notFound = await ctx
      .http()
      .get('/v1/admin/nope')
      .set(CLIENT_HEADER, ADMIN_CLIENT)
      .expect(404);
    expect(JSON.stringify(notFound.body)).not.toMatch(/stack|at \w+ \(/);
  });

  it('rejects oversized JSON bodies', async () => {
    const res = await ctx
      .http()
      .post('/v1/auth/login')
      .set('Content-Type', 'application/json')
      .send(
        JSON.stringify({
          email: 'a@b.co',
          password: 'x'.repeat(2_000_000),
          device: { platform: 'WEB' },
        }),
      );
    expect([413, 422]).toContain(res.status);
  });
});
