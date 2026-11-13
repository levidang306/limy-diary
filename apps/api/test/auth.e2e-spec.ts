import { authResponseSchema, sessionListResponseSchema, userSchema } from '@limy/contracts';

import {
  createTestApp,
  nextIp,
  PASSWORD,
  resetDb,
  signup,
  uniqueEmail,
  type TestContext,
} from './helpers.js';

const IOS = { platform: 'IOS' as const, name: 'iPhone' };
const WEB = { platform: 'WEB' as const };
const NEW_PASSWORD = 'another calm harbour 77';

let ctx: TestContext;

beforeAll(async () => {
  ctx = await createTestApp();
  await resetDb(ctx.prisma);
});

afterAll(async () => {
  await ctx.app.close();
});

const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
const login = (email: string, password = PASSWORD, ip?: string) =>
  ctx.http(ip).post('/v1/auth/login').send({ email, password, device: IOS });
const me = (token: string) => ctx.http().get('/v1/me').set(bearer(token));

describe('signup & login', () => {
  it('creates an account, normalises the email and sends a verification email', async () => {
    const email = uniqueEmail('New.Person');
    const res = await ctx
      .http()
      .post('/v1/auth/signup')
      .send({
        email: `  ${email.toUpperCase()} `,
        password: PASSWORD,
        displayName: ' Minh ',
        device: IOS,
      })
      .expect(201);
    const body = authResponseSchema.parse(res.body);
    expect(body.user.email).toBe(email.toLowerCase());
    expect(body.user.displayName).toBe('Minh');
    expect(body.user.emailVerified).toBe(false);
    expect(body.user.authProviders).toEqual(['PASSWORD']);
    expect(body.refreshToken).toBeDefined();
    expect(ctx.outbox.tokenFor(email.toLowerCase(), /Confirm your email/)).toBeTruthy();
    // Never store the password or the emailed token in plaintext.
    const user = await ctx.prisma.user.findUniqueOrThrow({ where: { email: email.toLowerCase() } });
    expect(user.passwordHash).toMatch(/^\$argon2id\$/);
  });

  it('rejects a duplicate email regardless of case', async () => {
    const { email } = await signup(ctx);
    const res = await ctx
      .http()
      .post('/v1/auth/signup')
      .send({ email: email.toUpperCase(), password: PASSWORD, displayName: 'X', device: IOS })
      .expect(409);
    expect(res.body.error.code).toBe('EMAIL_TAKEN');
  });

  it('validates input and rejects unknown fields', async () => {
    const res = await ctx
      .http()
      .post('/v1/auth/signup')
      .send({ email: 'nope', password: 'short', displayName: '', device: { platform: 'TV' } })
      .expect(422);
    expect(res.body.error.code).toBe('VALIDATION_FAILED');
    expect(res.body.error.details.map((d: { path: string }) => d.path)).toEqual(
      expect.arrayContaining(['email', 'password', 'displayName', 'device.platform']),
    );
    const extra = await ctx
      .http()
      .post('/v1/auth/signup')
      .send({
        email: uniqueEmail(),
        password: PASSWORD,
        displayName: 'X',
        device: IOS,
        role: 'admin',
      })
      .expect(422);
    expect(extra.body.error.message).toMatch(/Unrecognized key/);
  });

  it('logs in, and gives the same error for a wrong password and an unknown account', async () => {
    const { email } = await signup(ctx);
    const ok = await login(email).expect(200);
    expect(authResponseSchema.parse(ok.body).user.email).toBe(email);

    const wrong = await login(email, 'not the password').expect(401);
    const unknown = await login(uniqueEmail('ghost')).expect(401);
    expect(wrong.body.error).toMatchObject({ code: 'INVALID_CREDENTIALS' });
    expect(unknown.body.error.message).toBe(wrong.body.error.message);
  });

  it('locks an account after 5 failed attempts, even from different IPs and with the right password', async () => {
    const { email } = await signup(ctx);
    for (let i = 0; i < 5; i++) await login(email, 'wrong password', nextIp()).expect(401);
    const locked = await login(email, PASSWORD, nextIp()).expect(429);
    expect(locked.body.error.code).toBe('TOO_MANY_ATTEMPTS');
  });

  it('rate-limits login attempts per IP', async () => {
    const ip = nextIp();
    const statuses: number[] = [];
    for (let i = 0; i < 11; i++) statuses.push((await login(uniqueEmail('rl'), 'x', ip)).status);
    expect(statuses.slice(0, 10).every((s) => s === 401)).toBe(true);
    expect(statuses[10]).toBe(429);
  });
});

describe('access tokens & sessions', () => {
  it('protects routes by default', async () => {
    await ctx.http().get('/v1/me').expect(401);
    await me('not-a-jwt').expect(401);
    const { accessToken } = await signup(ctx);
    // Tampered signature.
    await me(accessToken.slice(0, -4) + 'AAAA').expect(401);
    const res = await me(accessToken).expect(200);
    expect(userSchema.parse(res.body).emailVerified).toBe(false);
  });

  it('rotates refresh tokens; an old token re-used within the grace window is just rejected', async () => {
    const { refreshToken } = await signup(ctx);
    const r1 = await ctx.http().post('/v1/auth/refresh').send({ refreshToken }).expect(200);
    const rotated = authResponseSchema.parse(r1.body).refreshToken!;
    expect(rotated).not.toBe(refreshToken);

    await ctx.http().post('/v1/auth/refresh').send({ refreshToken }).expect(401);
    // Session survives a benign client retry.
    await ctx.http().post('/v1/auth/refresh').send({ refreshToken: rotated }).expect(200);
  });

  it('revokes the whole session when an old refresh token is replayed later (theft detection)', async () => {
    const { refreshToken } = await signup(ctx);
    const r1 = await ctx.http().post('/v1/auth/refresh').send({ refreshToken }).expect(200);
    const { refreshToken: current, accessToken } = authResponseSchema.parse(r1.body);
    // Pretend the rotation happened a minute ago.
    await ctx.prisma.session.updateMany({
      where: { previousTokenHash: { not: null } },
      data: { lastUsedAt: new Date(Date.now() - 60_000) },
    });

    await ctx.http().post('/v1/auth/refresh').send({ refreshToken }).expect(401);
    await ctx.http().post('/v1/auth/refresh').send({ refreshToken: current }).expect(401);
    await me(accessToken).expect(401);
  });

  it('logout revokes the session immediately (access token stops working)', async () => {
    const { accessToken, refreshToken } = await signup(ctx);
    await me(accessToken).expect(200);
    await ctx.http().post('/v1/auth/logout').send({ refreshToken }).expect(204);
    await me(accessToken).expect(401);
    await ctx.http().post('/v1/auth/refresh').send({ refreshToken }).expect(401);
  });

  it('lists own devices and can revoke one — but never another user’s', async () => {
    const { email, accessToken } = await signup(ctx);
    const second = authResponseSchema.parse((await login(email).expect(200)).body);

    const list = sessionListResponseSchema.parse(
      (await ctx.http().get('/v1/auth/sessions').set(bearer(accessToken)).expect(200)).body,
    );
    expect(list.items).toHaveLength(2);
    expect(list.items.filter((s) => s.current)).toHaveLength(1);
    const other = list.items.find((s) => !s.current)!;

    const stranger = await signup(ctx);
    await ctx
      .http()
      .delete(`/v1/auth/sessions/${other.id}`)
      .set(bearer(stranger.accessToken))
      .expect(404);
    await me(second.accessToken).expect(200);

    await ctx.http().delete(`/v1/auth/sessions/${other.id}`).set(bearer(accessToken)).expect(204);
    await me(second.accessToken).expect(401);
    await me(accessToken).expect(200);
  });
});

describe('web clients (refresh cookie)', () => {
  it('sets an HttpOnly, SameSite=Strict cookie instead of returning the refresh token', async () => {
    const { res, body } = await signup(ctx, { platform: 'WEB' });
    expect(body.refreshToken).toBeUndefined();
    const cookie = String(res.headers['set-cookie']);
    expect(cookie).toMatch(/limy_rt=[A-Za-z0-9_-]{40,}/);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Strict/);
    expect(cookie).toMatch(/Path=\/v1\/auth/);
  });

  it('refreshes from the cookie only with the client header (CSRF defence), and logout clears it', async () => {
    const { res } = await signup(ctx, { platform: 'WEB' });
    const cookie = String(res.headers['set-cookie']).split(';')[0]!;

    const noHeader = await ctx
      .http()
      .post('/v1/auth/refresh')
      .set('Cookie', cookie)
      .send({})
      .expect(403);
    expect(noHeader.body.error.code).toBe('MISSING_CLIENT_HEADER');

    const ok = await ctx
      .http()
      .post('/v1/auth/refresh')
      .set('Cookie', cookie)
      .set('X-Limy-Client', 'web')
      .send({})
      .expect(200);
    expect(ok.body.refreshToken).toBeUndefined();
    const rotatedCookie = String(ok.headers['set-cookie']).split(';')[0]!;
    expect(rotatedCookie).not.toBe(cookie);

    const out = await ctx
      .http()
      .post('/v1/auth/logout')
      .set('Cookie', rotatedCookie)
      .set('X-Limy-Client', 'web')
      .send({})
      .expect(204);
    expect(String(out.headers['set-cookie'])).toMatch(/limy_rt=;/);
    await ctx
      .http()
      .post('/v1/auth/refresh')
      .set('Cookie', rotatedCookie)
      .set('X-Limy-Client', 'web')
      .send({})
      .expect(401);
  });
});

describe('email verification', () => {
  it('verifies with the emailed link token, once', async () => {
    const { email, accessToken } = await signup(ctx);
    const token = ctx.outbox.tokenFor(email, /Confirm your email/);
    await ctx.http().post('/v1/auth/verify-email').send({ token }).expect(204);
    expect((await me(accessToken)).body.emailVerified).toBe(true);
    const again = await ctx.http().post('/v1/auth/verify-email').send({ token }).expect(400);
    expect(again.body.error.code).toBe('INVALID_TOKEN');
    await ctx
      .http()
      .post('/v1/auth/verify-email')
      .send({ token: 'x'.repeat(43) })
      .expect(400);
  });

  it('stores only a hash of emailed tokens', async () => {
    const { email } = await signup(ctx);
    const token = ctx.outbox.tokenFor(email, /Confirm your email/);
    expect(await ctx.prisma.authToken.count({ where: { tokenHash: token } })).toBe(0);
  });
});

describe('password reset & change', () => {
  it('does not reveal whether an account exists', async () => {
    const before = ctx.outbox.sent.length;
    await ctx
      .http()
      .post('/v1/auth/password/forgot')
      .send({ email: uniqueEmail('nobody') })
      .expect(202);
    expect(ctx.outbox.sent.length).toBe(before);
  });

  it('resets the password, signs out every device and verifies the email', async () => {
    const { email, accessToken } = await signup(ctx);
    await ctx.http().post('/v1/auth/password/forgot').send({ email }).expect(202);
    const token = ctx.outbox.tokenFor(email, /Reset your Limy password/);

    await ctx
      .http()
      .post('/v1/auth/password/reset')
      .send({ token, newPassword: NEW_PASSWORD })
      .expect(204);
    await me(accessToken).expect(401);
    await login(email, PASSWORD).expect(401);
    const res = await login(email, NEW_PASSWORD).expect(200);
    expect(res.body.user.emailVerified).toBe(true);
    await ctx
      .http()
      .post('/v1/auth/password/reset')
      .send({ token, newPassword: 'yet another phrase 9' })
      .expect(400);
  });

  it('changes the password, keeping this device signed in and signing out the others', async () => {
    const { email, accessToken } = await signup(ctx);
    const other = (await login(email).expect(200)).body.accessToken as string;

    await ctx
      .http()
      .post('/v1/auth/password/change')
      .set(bearer(accessToken))
      .send({ currentPassword: 'wrong', newPassword: NEW_PASSWORD })
      .expect(401);
    await ctx
      .http()
      .post('/v1/auth/password/change')
      .set(bearer(accessToken))
      .send({ currentPassword: PASSWORD, newPassword: NEW_PASSWORD })
      .expect(204);
    await me(accessToken).expect(200);
    await me(other).expect(401);
    await login(email, NEW_PASSWORD).expect(200);
  });
});

describe('Google sign-in', () => {
  const googleLogin = (idToken: string, device: object = IOS) =>
    ctx.http().post('/v1/auth/google').send({ idToken, device });
  const register = (email: string, emailVerified = true) => {
    const idToken = `google-token-${email}-${Math.random()}`.padEnd(30, 'x');
    ctx.google.tokens.set(idToken, {
      sub: `sub-${email}`,
      email,
      emailVerified,
      name: 'Linh Tran',
    });
    return idToken;
  };

  it('creates a verified, password-less account and reuses it on the next sign-in', async () => {
    const email = uniqueEmail('g');
    const token = register(email);
    const first = authResponseSchema.parse((await googleLogin(token).expect(200)).body);
    expect(first.user).toMatchObject({
      email,
      emailVerified: true,
      hasPassword: false,
      authProviders: ['GOOGLE'],
      displayName: 'Linh Tran',
    });
    const second = authResponseSchema.parse((await googleLogin(token).expect(200)).body);
    expect(second.user.id).toBe(first.user.id);
  });

  it('links to an existing verified account and keeps its password', async () => {
    const { email, accessToken } = await signup(ctx);
    await ctx
      .http()
      .post('/v1/auth/verify-email')
      .send({ token: ctx.outbox.tokenFor(email, /Confirm/) })
      .expect(204);
    const res = authResponseSchema.parse((await googleLogin(register(email)).expect(200)).body);
    expect(res.user.authProviders.sort()).toEqual(['GOOGLE', 'PASSWORD']);
    await me(accessToken).expect(200);
    await login(email).expect(200);
  });

  it('takes over an unverified account: removes the squatter’s password and sessions', async () => {
    const { email, accessToken: squatter } = await signup(ctx); // never verified
    const res = authResponseSchema.parse((await googleLogin(register(email)).expect(200)).body);
    expect(res.user).toMatchObject({ emailVerified: true, hasPassword: false });
    await me(squatter).expect(401);
    await login(email).expect(401);
  });

  it('rejects unknown tokens and unverified Google emails', async () => {
    await googleLogin('x'.repeat(40)).expect(401);
    const res = await googleLogin(register(uniqueEmail('unverified'), false)).expect(401);
    expect(res.body.error.code).toBe('INVALID_GOOGLE_TOKEN');
  });

  it('uses the refresh cookie for web', async () => {
    const res = await googleLogin(register(uniqueEmail('gw')), WEB).expect(200);
    expect(res.body.refreshToken).toBeUndefined();
    expect(String(res.headers['set-cookie'])).toMatch(/limy_rt=/);
  });
});

describe('account status & profile', () => {
  it('suspension blocks existing tokens and new logins', async () => {
    const { email, accessToken } = await signup(ctx);
    await ctx.prisma.user.update({ where: { email }, data: { status: 'SUSPENDED' } });
    expect((await me(accessToken).expect(403)).body.error.code).toBe('ACCOUNT_SUSPENDED');
    await login(email).expect(403);
  });

  it('updates the profile with validation', async () => {
    const { accessToken } = await signup(ctx);
    const res = await ctx
      .http()
      .patch('/v1/me')
      .set(bearer(accessToken))
      .send({ displayName: 'Minh Anh', locale: 'vi', timezone: 'Asia/Ho_Chi_Minh' })
      .expect(200);
    expect(res.body).toMatchObject({
      displayName: 'Minh Anh',
      locale: 'vi',
      timezone: 'Asia/Ho_Chi_Minh',
    });
    await ctx.http().patch('/v1/me').set(bearer(accessToken)).send({}).expect(422);
    await ctx.http().patch('/v1/me').set(bearer(accessToken)).send({ email: 'x@y.z' }).expect(422);
  });
});
