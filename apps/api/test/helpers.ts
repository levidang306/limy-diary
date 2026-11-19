import { randomUUID } from 'node:crypto';

import { inviteInfoSchema } from '@limy/contracts';
import { createCoupleCrypto, createLimyCrypto, type LimyCrypto } from '@limy/crypto';
import sodium from 'libsodium-wrappers-sumo';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';

import { AppModule } from '../src/app.module.js';
import { GoogleVerifier, type GoogleIdentity } from '../src/auth/google-verifier.js';
import { configureApp } from '../src/bootstrap.js';
import { ENV, loadEnv } from '../src/config/env.js';
import {
  PUSH_TRANSPORT,
  type PushMessage,
  type PushTicket,
  type PushTransport,
} from '../src/notifications/notifications.service.js';
import { MAIL_TRANSPORT, type MailTransport, type OutgoingMail } from '../src/mail/mail.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

/** In-memory mail transport: tests read links straight out of "sent" emails. */
export class Outbox implements MailTransport {
  readonly sent: (OutgoingMail & { from: string })[] = [];
  async send(mail: OutgoingMail & { from: string }): Promise<void> {
    this.sent.push(mail);
  }
  /** Token from the most recent email to `to` whose subject matches. */
  tokenFor(to: string, subject: RegExp): string {
    const mail = [...this.sent].reverse().find((m) => m.to === to && subject.test(m.subject));
    const token = mail?.text.match(/#token=([A-Za-z0-9_-]+)/)?.[1];
    if (!token) throw new Error(`no token mail for ${to} matching ${subject}`);
    return token;
  }
}

/** Records pushes instead of sending them; `dead` tokens report DeviceNotRegistered. */
export class PushRecorder implements PushTransport {
  readonly sent: PushMessage[] = [];
  readonly dead = new Set<string>();
  async send(messages: PushMessage[]): Promise<PushTicket[]> {
    this.sent.push(...messages);
    return messages.map((m) =>
      this.dead.has(m.to)
        ? { status: 'error' as const, details: { error: 'DeviceNotRegistered' } }
        : { status: 'ok' as const },
    );
  }
}

/** Fake Google: tests register ID tokens → identities. */
export class FakeGoogle {
  readonly enabled = true;
  readonly tokens = new Map<string, GoogleIdentity>();
  async verify(idToken: string): Promise<GoogleIdentity | null> {
    return this.tokens.get(idToken) ?? null;
  }
}

export interface TestContext {
  app: INestApplication<App>;
  prisma: PrismaService;
  outbox: Outbox;
  google: FakeGoogle;
  push: PushRecorder;
  /** Request builder with a unique client IP (X-Forwarded-For) so per-IP rate limits don't bleed across tests. */
  http: (ip?: string) => {
    get: (url: string) => request.Test;
    post: (url: string) => request.Test;
    patch: (url: string) => request.Test;
    put: (url: string) => request.Test;
    delete: (url: string) => request.Test;
    options: (url: string) => request.Test;
  };
}

let ipCounter = 1;
export const nextIp = () => `10.${Math.floor(ipCounter / 250) % 250}.${ipCounter++ % 250}.1`;

export async function createTestApp(): Promise<TestContext> {
  const env = loadEnv({
    ...process.env,
    NODE_ENV: 'test',
    LOG_LEVEL: 'silent',
    CORS_ORIGINS: 'http://localhost:8081',
    TRUST_PROXY: 'true',
    PASSWORD_BREACH_CHECK: 'false',
    APP_URL: 'http://localhost:8081',
    S3_BUCKET: 'limy-media-test',
    S3_SETUP_BUCKET: 'true',
    STORAGE_QUOTA_BYTES: String(3 * 1024 * 1024),
  });
  const outbox = new Outbox();
  const google = new FakeGoogle();
  const push = new PushRecorder();
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(ENV)
    .useValue(env)
    .overrideProvider(MAIL_TRANSPORT)
    .useValue(outbox)
    .overrideProvider(GoogleVerifier)
    .useValue(google)
    .overrideProvider(PUSH_TRANSPORT)
    .useValue(push)
    .compile();
  const app = configureApp(moduleRef.createNestApplication()) as INestApplication<App>;
  await app.init();
  const prisma = app.get(PrismaService);

  const http = (ip = nextIp()) => {
    const server = app.getHttpServer();
    const wrap = (t: request.Test) => t.set('X-Forwarded-For', ip);
    return {
      get: (url: string) => wrap(request(server).get(url)),
      post: (url: string) => wrap(request(server).post(url)),
      patch: (url: string) => wrap(request(server).patch(url)),
      put: (url: string) => wrap(request(server).put(url)),
      delete: (url: string) => wrap(request(server).delete(url)),
      options: (url: string) => wrap(request(server).options(url)),
    };
  };
  return { app, prisma, outbox, google, push, http };
}

/** Wipe user data between test files (cascades to sessions, tokens, oauth accounts). */
export async function resetDb(prisma: PrismaService): Promise<void> {
  await prisma.$executeRawUnsafe('TRUNCATE "User", "AppConfig" CASCADE'); // cascades to sessions, tokens, keys
}

let userCounter = 0;
export const uniqueEmail = (prefix = 'user') =>
  `${prefix}.${Date.now()}.${userCounter++}@example.com`;
export const PASSWORD = 'a quiet violet lantern 42';

export async function signup(
  ctx: TestContext,
  opts: { email?: string; platform?: 'IOS' | 'ANDROID' | 'WEB'; password?: string } = {},
): Promise<{
  email: string;
  accessToken: string;
  refreshToken: string;
  body: Record<string, unknown>;
  res: request.Response;
}> {
  const email = opts.email ?? uniqueEmail();
  const res = await ctx
    .http()
    .post('/v1/auth/signup')
    .send({
      email,
      password: opts.password ?? PASSWORD,
      displayName: 'Test',
      device: { platform: opts.platform ?? 'IOS', name: 'Test phone' },
    })
    .expect(201);
  return {
    email,
    accessToken: res.body.accessToken as string,
    refreshToken: res.body.refreshToken as string,
    body: res.body,
    res,
  };
}

// ---- E2EE helpers (real ciphertext, fast Argon2 cost) -----------------------------------

export const FAST_KDF = { opsLimit: 1, memLimit: 8 * 1024 * 1024 };

let cryptoInstance: LimyCrypto | null = null;
export async function testCrypto(): Promise<LimyCrypto> {
  if (!cryptoInstance) {
    await sodium.ready;
    cryptoInstance = createLimyCrypto(sodium);
  }
  return cryptoInstance;
}

/** Signed-up user with diary keys set up; returns the UMK so tests can encrypt like the app does. */
export async function userWithKeys(ctx: TestContext) {
  const c = await testCrypto();
  const s = await signup(ctx);
  const auth = { Authorization: `Bearer ${s.accessToken}` };
  const me = (await ctx.http().get('/v1/me').set(auth).expect(200)).body as { id: string };
  const { umk, upload: u } = c.setupUserKeys(me.id, 'violet harbour lantern morning', FAST_KDF);
  await ctx
    .http()
    .put('/v1/keys')
    .set(auth)
    .send({
      suite: u.suite,
      umkVersion: u.umkVersion,
      kdf: { salt: c.toB64(u.kdf.salt), opsLimit: u.kdf.opsLimit, memLimit: u.kdf.memLimit },
      umkWrappedByPass: c.toB64(u.umkWrappedByPass),
      umkWrappedByRecovery: c.toB64(u.umkWrappedByRecovery),
      publicKey: c.toB64(u.publicKey),
      privateKeyWrapped: c.toB64(u.privateKeyWrapped),
      umkVerifier: c.toB64(u.umkVerifier),
    })
    .expect(200);
  return { ...s, userId: me.id, umk, auth };
}

/** `userWithKeys` with a confirmed email (needed for couple spaces). */
export async function verifiedUserWithKeys(ctx: TestContext) {
  const p = await userWithKeys(ctx);
  await ctx
    .http()
    .post('/v1/auth/verify-email')
    .send({ token: ctx.outbox.tokenFor(p.email, /Confirm your email/) })
    .expect(204);
  return p;
}

/** Two verified people sharing a space; returns the CSK as the app would hold it. */
export async function pairCouple(ctx: TestContext) {
  const c = await testCrypto();
  const cc = createCoupleCrypto(c);
  const a = await verifiedUserWithKeys(ctx);
  const b = await verifiedUserWithKeys(ctx);
  const spaceId = randomUUID();
  const csk = c.randomKey();
  await ctx
    .http()
    .post('/v1/couples')
    .set(a.auth)
    .send({ id: spaceId, wrappedCsk: c.toB64(cc.wrapCsk(a.umk, csk, spaceId, a.userId, 1)) })
    .expect(201);
  const inv = cc.createInvite(csk, 1);
  await ctx
    .http()
    .post('/v1/couples/current/invites')
    .set(a.auth)
    .send({
      lookupId: inv.lookupId,
      kdfSalt: c.toB64(inv.kdfSalt),
      wrappedCsk: c.toB64(inv.wrappedCsk),
      proof: c.toB64(inv.proof),
    })
    .expect(201);
  const info = inviteInfoSchema.parse(
    (await ctx.http().get(`/v1/invites/${inv.lookupId}`).set(b.auth)).body,
  );
  const opened = cc.openInvite(cc.parseInviteCode(inv.code), {
    kdfSalt: c.fromB64(info.kdfSalt),
    wrappedCsk: c.fromB64(info.wrappedCsk),
    cskVersion: 1,
  });
  await ctx
    .http()
    .post(`/v1/invites/${inv.lookupId}/accept`)
    .set(b.auth)
    .send({
      proof: c.toB64(opened.proof),
      wrappedCsk: c.toB64(cc.wrapCsk(b.umk, opened.csk, spaceId, b.userId, 1)),
    })
    .expect(200);
  return { a, b, spaceId, csk };
}
