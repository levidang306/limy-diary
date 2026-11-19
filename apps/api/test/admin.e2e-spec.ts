import { randomBytes, randomUUID } from 'node:crypto';

import {
  ADMIN_CLIENT,
  ADMIN_FORBIDDEN_FIELD_PATTERN,
  adminAccountListSchema,
  adminAuditListSchema,
  adminConfigListSchema,
  adminCoupleDetailSchema,
  adminCoupleListResponseSchema,
  adminEnrollLinkSchema,
  adminEnrollStartResponseSchema,
  adminMeSchema,
  adminOverviewSchema,
  adminReportListResponseSchema,
  adminStorageSchema,
  adminSystemSchema,
  adminUserDetailSchema,
  adminUserListResponseSchema,
  CLIENT_HEADER,
  publicConfigSchema,
  type AdminRole,
} from '@limy/contracts';
import type request from 'supertest';

import { AdminAccountsService } from '../src/admin/admin-accounts.service.js';
import { base32Decode, timeStep, totpAt } from '../src/admin/totp.js';
import {
  createTestApp,
  pairCouple,
  PASSWORD,
  resetDb,
  signup,
  uniqueEmail,
  verifiedUserWithKeys,
  type TestContext,
} from './helpers.js';

let ctx: TestContext;
const ADMIN_PASSWORD = 'correct horse admin battery 77';

beforeAll(async () => {
  ctx = await createTestApp();
  await resetDb(ctx.prisma);
  await ctx.prisma.$executeRawUnsafe('TRUNCATE "AdminUser" CASCADE');
});
afterAll(async () => {
  await ctx.app.close();
});

// ---- Helpers ------------------------------------------------------------------------------

interface Admin {
  id: string;
  email: string;
  role: AdminRole;
  secret: string;
  cookie: string;
  /** Next unused TOTP step offset (codes can't be replayed). */
  nextStep: number;
}

const codeAt = (secret: string, step: number) => totpAt(base32Decode(secret), step);
const sessionCookie = (res: request.Response) => {
  const raw = ([] as string[]).concat(res.headers['set-cookie'] ?? []);
  const c = raw.find((v) => v.startsWith('limy_admin='));
  if (!c) throw new Error('no admin cookie');
  return c.split(';')[0]!;
};

/** Admin request builder: client header always set, cookie when given. */
const as = (cookie?: string) => {
  const h = ctx.http();
  const wrap = (t: request.Test) => {
    t.set(CLIENT_HEADER, ADMIN_CLIENT);
    return cookie ? t.set('Cookie', cookie) : t;
  };
  return {
    get: (u: string) => wrap(h.get(u)),
    post: (u: string) => wrap(h.post(u)),
    patch: (u: string) => wrap(h.patch(u)),
    put: (u: string) => wrap(h.put(u)),
    delete: (u: string) => wrap(h.delete(u)),
  };
};

async function enroll(link: string): Promise<{ secret: string; cookie: string; step: number }> {
  const token = link.split('#enroll=')[1]!;
  const start = adminEnrollStartResponseSchema.parse(
    (await as().post('/v1/admin/auth/enroll/start').send({ token }).expect(200)).body,
  );
  const step = timeStep();
  const res = await as()
    .post('/v1/admin/auth/enroll/finish')
    .send({ token, password: ADMIN_PASSWORD, totp: codeAt(start.secret, step) })
    .expect(204);
  return { secret: start.secret, cookie: sessionCookie(res), step };
}

async function makeAdmin(role: AdminRole): Promise<Admin> {
  const email = uniqueEmail(`admin-${role.toLowerCase()}`);
  const link = await ctx.app
    .get(AdminAccountsService)
    .create(null, { email, displayName: `Test ${role}`, role });
  const e = await enroll(link.enrollUrl);
  return {
    id: link.admin.id,
    email,
    role,
    secret: e.secret,
    cookie: e.cookie,
    nextStep: e.step + 1,
  };
}

/**
 * Fresh login. Codes can't be reused, so tests "let time pass" by moving the last used step back
 * instead of waiting 30 s between logins of the same admin.
 */
async function login(a: Admin): Promise<request.Response> {
  await ctx.prisma.adminUser.update({
    where: { id: a.id },
    data: { totpLastStep: timeStep() - 3 },
  });
  const step = timeStep() - 1;
  a.nextStep = step + 1;
  return as()
    .post('/v1/admin/auth/login')
    .send({
      email: a.email,
      password: ADMIN_PASSWORD,
      totp: codeAt(a.secret, step),
    });
}

async function auditCount(): Promise<number> {
  return ctx.prisma.adminAuditLog.count();
}

/** Every property name in a JSON value (for the forbidden-field scan). */
function keysOf(v: unknown, out: string[] = []): string[] {
  if (Array.isArray(v)) v.forEach((x) => keysOf(x, out));
  else if (v && typeof v === 'object')
    for (const [k, x] of Object.entries(v)) {
      out.push(k);
      keysOf(x, out);
    }
  return out;
}

let superAdmin: Admin;
let support: Admin;
let analyst: Admin;

beforeAll(async () => {
  superAdmin = await makeAdmin('SUPER_ADMIN');
  support = await makeAdmin('SUPPORT');
  analyst = await makeAdmin('ANALYST');
});

// ---- Realm separation & login ------------------------------------------------------------------

describe('admin realm', () => {
  it('requires the client header, then a session; user tokens mean nothing there', async () => {
    await ctx.http().get('/v1/admin/auth/me').set('Cookie', superAdmin.cookie).expect(403);
    await as().get('/v1/admin/auth/me').expect(401);
    const user = await signup(ctx);
    await as()
      .get('/v1/admin/users')
      .set('Authorization', `Bearer ${user.accessToken}`)
      .expect(401);
    // …and an admin cookie is no user session.
    await ctx.http().get('/v1/me').set('Cookie', superAdmin.cookie).expect(401);
    const me = adminMeSchema.parse(
      (await as(superAdmin.cookie).get('/v1/admin/auth/me').expect(200)).body,
    );
    expect(me.role).toBe('SUPER_ADMIN');
  });

  it('sets a strict, HttpOnly, path-scoped cookie', async () => {
    const res = await login(support);
    expect(res.status).toBe(204);
    const raw = ([] as string[]).concat(res.headers['set-cookie'] ?? []).join(';');
    expect(raw).toMatch(/HttpOnly/i);
    expect(raw).toMatch(/SameSite=Strict/i);
    expect(raw).toMatch(/Path=\/v1\/admin/);
    support.cookie = sessionCookie(res);
  });

  it('gives one generic error for every bad login, audits failures and refuses replayed codes', async () => {
    const step = timeStep();
    const wrongPassword = await as()
      .post('/v1/admin/auth/login')
      .send({
        email: analyst.email,
        password: 'nope nope nope',
        totp: codeAt(analyst.secret, step),
      })
      .expect(401);
    const wrongCode = await as()
      .post('/v1/admin/auth/login')
      .send({
        email: analyst.email,
        password: ADMIN_PASSWORD,
        totp: '000000' === codeAt(analyst.secret, step) ? '111111' : '000000',
      })
      .expect(401);
    const unknown = await as()
      .post('/v1/admin/auth/login')
      .send({ email: 'nobody@example.com', password: ADMIN_PASSWORD, totp: '123456' })
      .expect(401);
    expect(wrongPassword.body.error).toEqual({
      ...wrongCode.body.error,
      requestId: wrongPassword.body.error.requestId,
    });
    expect(unknown.body.error.message).toBe(wrongCode.body.error.message);
    const failures = await ctx.prisma.adminAuditLog.findMany({
      where: { adminId: analyst.id, action: 'admin.login_failed' },
    });
    expect(failures.map((f) => (f.metadata as { factor: string }).factor).sort()).toEqual([
      'code',
      'password',
    ]);

    const ok = await login(analyst);
    expect(ok.status).toBe(204);
    analyst.cookie = sessionCookie(ok);
    // The same code again is a replay.
    await as()
      .post('/v1/admin/auth/login')
      .send({
        email: analyst.email,
        password: ADMIN_PASSWORD,
        totp: codeAt(analyst.secret, analyst.nextStep - 1),
      })
      .expect(401);
  });

  it('ends sessions on logout, after idling, and when the admin is disabled', async () => {
    const extra = await makeAdmin('SUPPORT');
    await as(extra.cookie).post('/v1/admin/auth/logout').expect(204);
    await as(extra.cookie).get('/v1/admin/auth/me').expect(401);

    const again = await login(extra);
    const cookie = sessionCookie(again);
    await ctx.prisma.adminSession.updateMany({
      where: { adminId: extra.id, revokedAt: null },
      data: { lastUsedAt: new Date(Date.now() - 31 * 60_000) },
    });
    await as(cookie).get('/v1/admin/auth/me').expect(401);

    const third = sessionCookie(await login(extra));
    await as(superAdmin.cookie)
      .patch(`/v1/admin/admins/${extra.id}`)
      .send({ disabled: true })
      .expect(200);
    await as(third).get('/v1/admin/auth/me').expect(401);
    expect((await login(extra)).status).toBe(401);
  });
});

// ---- RBAC ------------------------------------------------------------------------------------

describe('roles', () => {
  it('follows the capability matrix on every route', async () => {
    const user = await signup(ctx);
    const me = (await ctx.http().get('/v1/me').set('Authorization', `Bearer ${user.accessToken}`))
      .body as { id: string };
    const fakeId = randomUUID();
    const S = 'SUPER_ADMIN',
      P = 'SUPPORT',
      A = 'ANALYST';
    const cases: [string, string, AdminRole[], object?][] = [
      ['get', '/v1/admin/users', [S, P]],
      ['get', `/v1/admin/users/${me.id}`, [S, P]],
      ['post', `/v1/admin/users/${fakeId}/suspend`, [S, P], { reason: 'rbac test' }],
      ['post', `/v1/admin/users/${fakeId}/reactivate`, [S, P], { reason: 'rbac test' }],
      ['delete', `/v1/admin/users/${fakeId}`, [S], { reason: 'rbac test' }],
      ['get', '/v1/admin/couples', [S, P]],
      ['get', `/v1/admin/couples/${fakeId}`, [S, P]],
      ['get', '/v1/admin/reports', [S, P]],
      ['patch', `/v1/admin/reports/${fakeId}`, [S, P], { status: 'IN_REVIEW' }],
      ['get', '/v1/admin/stats/overview', [S, P, A]],
      ['get', '/v1/admin/stats/storage', [S, P, A]],
      ['get', '/v1/admin/system', [S, P, A]],
      ['get', '/v1/admin/config', [S, P, A]],
      ['put', '/v1/admin/config/app.maintenanceMessage', [S], { value: '' }],
      ['get', '/v1/admin/audit-log', [S]],
      ['get', '/v1/admin/admins', [S]],
      ['post', '/v1/admin/admins', [S], { email: 'x', displayName: 'x', role: 'ANALYST' }],
      ['patch', `/v1/admin/admins/${fakeId}`, [S], { disabled: true }],
      ['post', `/v1/admin/admins/${fakeId}/reset`, [S]],
      ['get', '/v1/admin/auth/me', [S, P, A]],
    ];
    for (const [method, url, allowed, body] of cases) {
      for (const a of [superAdmin, support, analyst]) {
        const req = (as(a.cookie) as Record<string, (u: string) => request.Test>)[method]!(url);
        const res = await (body ? req.send(body) : req);
        if (allowed.includes(a.role))
          expect(res.status, `${a.role} ${method} ${url}`).not.toBe(403);
        else {
          expect(res.status, `${a.role} ${method} ${url}`).toBe(403);
          expect(res.body.error.code).toBe('ADMIN_FORBIDDEN');
        }
      }
    }
  });
});

// ---- Users, couples, reports -----------------------------------------------------------------

describe('people', () => {
  it('lists, searches and shows metadata about a person and their couple', async () => {
    const { a, b, spaceId } = await pairCouple(ctx);
    await ctx.prisma.entry.createMany({
      data: [
        {
          id: randomUUID(),
          authorId: a.userId,
          scope: 'PERSONAL',
          occurredOn: new Date('2026-11-01'),
          ciphertext: randomBytes(64),
          wrappedDek: randomBytes(72),
          wrapKeyVersion: 1,
        },
        {
          id: randomUUID(),
          authorId: a.userId,
          scope: 'SHARED',
          coupleSpaceId: spaceId,
          occurredOn: new Date('2026-11-02'),
          ciphertext: randomBytes(64),
          wrappedDek: randomBytes(72),
          wrapKeyVersion: 1,
        },
        {
          id: randomUUID(),
          authorId: a.userId,
          scope: 'PERSONAL',
          status: 'DRAFT',
          occurredOn: new Date('2026-11-03'),
          ciphertext: randomBytes(64),
          wrappedDek: randomBytes(72),
          wrapKeyVersion: 1,
        },
      ],
    });
    const list = adminUserListResponseSchema.parse(
      (
        await as(support.cookie)
          .get(`/v1/admin/users?q=${encodeURIComponent(a.email.slice(0, 20))}`)
          .expect(200)
      ).body,
    );
    expect(list.items.map((u) => u.id)).toContain(a.userId);
    const byId = adminUserListResponseSchema.parse(
      (await as(support.cookie).get(`/v1/admin/users?q=${a.userId}`).expect(200)).body,
    );
    expect(byId.items).toHaveLength(1);

    const detail = adminUserDetailSchema.parse(
      (await as(support.cookie).get(`/v1/admin/users/${a.userId}`).expect(200)).body,
    );
    expect(detail.entries).toEqual({ personal: 1, shared: 1, drafts: 1, recentlyDeleted: 0 });
    expect(detail.diaryKeysSetUp).toBe(true);
    expect(detail.couple?.partner?.id).toBe(b.userId);
    expect(detail.signInMethods).toEqual(['PASSWORD']);

    const couple = adminCoupleDetailSchema.parse(
      (await as(support.cookie).get(`/v1/admin/couples/${spaceId}`).expect(200)).body,
    );
    expect(couple.members.map((m) => m.userId).sort()).toEqual([a.userId, b.userId].sort());
    expect(couple.sharedEntries).toBe(1);
    const couples = adminCoupleListResponseSchema.parse(
      (await as(support.cookie).get('/v1/admin/couples?status=ACTIVE').expect(200)).body,
    );
    expect(couples.items.some((c) => c.id === spaceId)).toBe(true);
    await as(support.cookie).get(`/v1/admin/users/${randomUUID()}`).expect(404);
  });

  it('suspends at once, reactivates, and schedules deletion (super admin only to undo)', async () => {
    const p = await verifiedUserWithKeys(ctx);
    await as(support.cookie)
      .post(`/v1/admin/users/${p.userId}/suspend`)
      .send({ reason: 'x' })
      .expect(422);
    await as(support.cookie)
      .post(`/v1/admin/users/${p.userId}/suspend`)
      .send({ reason: 'Spam reports' })
      .expect(204);
    const blocked = await ctx.http().get('/v1/me').set(p.auth);
    expect(blocked.status).toBe(401); // session revoked
    const relogin = await ctx
      .http()
      .post('/v1/auth/login')
      .send({ email: p.email, password: PASSWORD, device: { platform: 'IOS' } });
    expect(relogin.body.error.code).toBe('ACCOUNT_SUSPENDED');
    await as(support.cookie)
      .post(`/v1/admin/users/${p.userId}/suspend`)
      .send({ reason: 'Again' })
      .expect(409);

    await as(support.cookie)
      .post(`/v1/admin/users/${p.userId}/reactivate`)
      .send({ reason: 'Resolved with the person' })
      .expect(204);
    await ctx
      .http()
      .post('/v1/auth/login')
      .send({ email: p.email, password: PASSWORD, device: { platform: 'IOS' } })
      .expect(200);

    await as(superAdmin.cookie)
      .delete(`/v1/admin/users/${p.userId}`)
      .send({ reason: 'Deletion requested by email' })
      .expect(204);
    const detail = adminUserDetailSchema.parse(
      (await as(support.cookie).get(`/v1/admin/users/${p.userId}`).expect(200)).body,
    );
    expect(detail.status).toBe('PENDING_DELETION');
    expect(detail.lastActiveAt).not.toBeNull(); // revoked sessions still tell when they were last used
    expect(detail.devices).toEqual([]);
    expect(detail.deletionRequestedAt).not.toBeNull();
    expect(detail.history.map((h) => h.action)).toEqual([
      'user.schedule_deletion',
      'user.reactivate',
      'user.suspend',
    ]);
    expect(detail.history[2]!.reason).toBe('Spam reports');
    const undo = await as(support.cookie)
      .post(`/v1/admin/users/${p.userId}/reactivate`)
      .send({ reason: 'Changed their mind' })
      .expect(409);
    expect(undo.body.error.message).toMatch(/super admin/);
    await as(superAdmin.cookie)
      .post(`/v1/admin/users/${p.userId}/reactivate`)
      .send({ reason: 'Changed their mind' })
      .expect(204);
  });

  it('takes reports from people and lets support triage them', async () => {
    const { a, b } = await pairCouple(ctx);
    const loner = await verifiedUserWithKeys(ctx);
    await ctx
      .http()
      .post('/v1/reports')
      .set(a.auth)
      .send({ targetType: 'APP', reason: 'BUG', details: 'Photos upload slowly on 3G' })
      .expect(201);
    const partnerReport = await ctx
      .http()
      .post('/v1/reports')
      .set(a.auth)
      .send({ targetType: 'PARTNER', reason: 'SAFETY', details: 'I need help leaving safely' })
      .expect(201);
    await ctx
      .http()
      .post('/v1/reports')
      .set(loner.auth)
      .send({ targetType: 'PARTNER', reason: 'SAFETY', details: 'no partner' })
      .expect(404);
    // The client can't choose a target: unknown fields are rejected.
    await ctx
      .http()
      .post('/v1/reports')
      .set(a.auth)
      .send({ targetType: 'PARTNER', targetId: loner.userId, reason: 'OTHER', details: 'x' })
      .expect(422);

    const open = adminReportListResponseSchema.parse(
      (await as(support.cookie).get('/v1/admin/reports?status=OPEN').expect(200)).body,
    );
    const mine = open.items.find((r) => r.id === partnerReport.body.id)!;
    expect(mine.target?.id).toBe(b.userId);
    expect(mine.reporter.id).toBe(a.userId);
    expect(open.counts.OPEN).toBeGreaterThanOrEqual(2);

    const updated = await as(support.cookie)
      .patch(`/v1/admin/reports/${mine.id}`)
      .send({ status: 'RESOLVED', note: 'Shared safety resources' })
      .expect(200);
    expect(updated.body.status).toBe('RESOLVED');
    expect(updated.body.handledBy.id).toBe(support.id);
    expect(updated.body.resolvedAt).not.toBeNull();
  });
});

// ---- Config ------------------------------------------------------------------------------------

describe('config', () => {
  it('validates values, applies them at once and exposes the public part', async () => {
    await as(superAdmin.cookie)
      .put('/v1/admin/config/signups.enabled')
      .send({ value: 'no' })
      .expect(422);
    await as(superAdmin.cookie)
      .put('/v1/admin/config/no.such.key')
      .send({ value: true })
      .expect(422);
    await as(superAdmin.cookie)
      .put('/v1/admin/config/signups.enabled')
      .send({ value: false })
      .expect(200);
    const closed = await ctx
      .http()
      .post('/v1/auth/signup')
      .send({
        email: uniqueEmail(),
        password: PASSWORD,
        displayName: 'X',
        device: { platform: 'WEB' },
      })
      .expect(403);
    expect(closed.body.error.code).toBe('SIGNUPS_CLOSED');
    await as(superAdmin.cookie)
      .put('/v1/admin/config/app.maintenanceMessage')
      .send({ value: '  Back in 10 minutes  ' })
      .expect(200);
    const pub = publicConfigSchema.parse((await ctx.http().get('/v1/config').expect(200)).body);
    expect(pub).toEqual({
      signupsOpen: false,
      maintenanceMessage: 'Back in 10 minutes',
      features: { memoryFilms: true },
    });
    await as(superAdmin.cookie)
      .put('/v1/admin/config/signups.enabled')
      .send({ value: true })
      .expect(200);
    await as(superAdmin.cookie)
      .put('/v1/admin/config/app.maintenanceMessage')
      .send({ value: '' })
      .expect(200);

    // Quota override reaches the people's storage meter; null goes back to the server default.
    const p = await signup(ctx);
    const auth = { Authorization: `Bearer ${p.accessToken}` };
    await as(superAdmin.cookie)
      .put('/v1/admin/config/storage.quotaBytes')
      .send({ value: 500 * 1024 * 1024 })
      .expect(200);
    expect((await ctx.http().get('/v1/me/storage').set(auth)).body.quotaBytes).toBe(
      500 * 1024 * 1024,
    );
    const reset = await as(superAdmin.cookie)
      .put('/v1/admin/config/storage.quotaBytes')
      .send({ value: null })
      .expect(200);
    expect(reset.body.effectiveValue).toBe(3 * 1024 * 1024);
    const list = adminConfigListSchema.parse(
      (await as(analyst.cookie).get('/v1/admin/config').expect(200)).body,
    );
    expect(list.items.find((i) => i.key === 'storage.quotaBytes')?.updatedBy).toBe(
      superAdmin.email,
    );
  });
});

// ---- Admin accounts ------------------------------------------------------------------------------

describe('admin accounts', () => {
  it('invites with a one-time link, protects self and the last super admin, resets', async () => {
    const created = adminEnrollLinkSchema.parse(
      (
        await as(superAdmin.cookie)
          .post('/v1/admin/admins')
          .send({ email: uniqueEmail('invited'), displayName: 'Invited', role: 'ANALYST' })
          .expect(201)
      ).body,
    );
    expect(created.admin.status).toBe('INVITED');
    const token = created.enrollUrl.split('#enroll=')[1]!;
    // Opening the link twice (reload, double-mounted effect) shows the same authenticator secret.
    const [s1, s2] = await Promise.all(
      [1, 2].map(
        async () =>
          (await as().post('/v1/admin/auth/enroll/start').send({ token }).expect(200)).body.secret,
      ),
    );
    expect(s1).toBe(s2);
    const e = await enroll(created.enrollUrl);
    await as().post('/v1/admin/auth/enroll/start').send({ token }).expect(400); // used
    await as(e.cookie).get('/v1/admin/stats/overview').expect(200);

    await as(superAdmin.cookie)
      .patch(`/v1/admin/admins/${superAdmin.id}`)
      .send({ role: 'ANALYST' })
      .expect(409);
    const accounts = adminAccountListSchema.parse(
      (await as(superAdmin.cookie).get('/v1/admin/admins').expect(200)).body,
    );
    expect(accounts.items.find((x) => x.id === created.admin.id)?.status).toBe('ACTIVE');

    // Promote, then demoting the other super admin works but not the last one.
    await as(superAdmin.cookie)
      .patch(`/v1/admin/admins/${created.admin.id}`)
      .send({ role: 'SUPER_ADMIN' })
      .expect(200);
    await as(superAdmin.cookie)
      .patch(`/v1/admin/admins/${created.admin.id}`)
      .send({ role: 'ANALYST' })
      .expect(200);
    await ctx.prisma.adminUser.updateMany({
      where: { role: 'SUPER_ADMIN', id: { not: superAdmin.id } },
      data: { role: 'SUPPORT' },
    });
    const other = await makeAdmin('SUPER_ADMIN');
    await as(other.cookie)
      .patch(`/v1/admin/admins/${superAdmin.id}`)
      .send({ disabled: true })
      .expect(200);
    await as(superAdmin.cookie).get('/v1/admin/auth/me').expect(401);
    // `other` is now the only active super admin: no one can disable or demote it.
    await as(other.cookie)
      .patch(`/v1/admin/admins/${superAdmin.id}`)
      .send({ disabled: false })
      .expect(200);
    superAdmin.cookie = sessionCookie(await login(superAdmin));
    await as(superAdmin.cookie)
      .patch(`/v1/admin/admins/${other.id}`)
      .send({ role: 'SUPPORT' })
      .expect(200);
    const lonely = await as(other.cookie).get('/v1/admin/auth/me');
    expect(lonely.status).toBe(401); // role changes end sessions
    await ctx.prisma.adminUser.updateMany({
      where: { role: 'SUPER_ADMIN', id: { not: superAdmin.id } },
      data: { role: 'SUPPORT' },
    });
    const last = await as(superAdmin.cookie)
      .patch(`/v1/admin/admins/${other.id}`)
      .send({ role: 'SUPER_ADMIN' })
      .expect(200);
    expect(last.body.role).toBe('SUPER_ADMIN');

    const reset = adminEnrollLinkSchema.parse(
      (await as(superAdmin.cookie).post(`/v1/admin/admins/${created.admin.id}/reset`).expect(200))
        .body,
    );
    expect(reset.admin.status).toBe('INVITED');
    await as(e.cookie).get('/v1/admin/stats/overview').expect(401);
  });
});

// ---- Audit & data minimisation ---------------------------------------------------------------------

describe('audit log', () => {
  it('is append-only at the database level', async () => {
    await expect(
      ctx.prisma.$executeRawUnsafe('UPDATE "AdminAuditLog" SET action = \'x\''),
    ).rejects.toThrow(/append-only/);
    await expect(ctx.prisma.$executeRawUnsafe('DELETE FROM "AdminAuditLog"')).rejects.toThrow(
      /append-only/,
    );
  });

  it('records every admin mutation — and every mutation route is covered here', async () => {
    const target = await verifiedUserWithKeys(ctx);
    const { a } = await pairCouple(ctx);
    const report = await ctx
      .http()
      .post('/v1/reports')
      .set(a.auth)
      .send({ targetType: 'APP', reason: 'OTHER', details: 'audit me' })
      .expect(201);
    const victim = await makeAdmin('ANALYST');
    let invited = '';

    const freshLogin = await makeAdmin('SUPPORT');
    const mutations: Record<string, { action: string; run: () => Promise<unknown> }> = {
      'POST /v1/admin/auth/login': { action: 'admin.login', run: () => login(freshLogin) },
      'POST /v1/admin/auth/logout': {
        action: 'admin.logout',
        run: async () =>
          as(sessionCookie(await login(freshLogin)))
            .post('/v1/admin/auth/logout')
            .expect(204),
      },
      'POST /v1/admin/auth/enroll/start': {
        action: 'admin.enroll_start',
        run: async () => {
          const l = await as(superAdmin.cookie)
            .post('/v1/admin/admins')
            .send({ email: uniqueEmail('e'), displayName: 'E', role: 'ANALYST' });
          return as()
            .post('/v1/admin/auth/enroll/start')
            .send({ token: l.body.enrollUrl.split('#enroll=')[1] })
            .expect(200);
        },
      },
      'POST /v1/admin/auth/enroll/finish': {
        action: 'admin.enroll',
        run: async () => {
          const l = await as(superAdmin.cookie)
            .post('/v1/admin/admins')
            .send({ email: uniqueEmail('f'), displayName: 'F', role: 'ANALYST' });
          return enroll(l.body.enrollUrl);
        },
      },
      'POST /v1/admin/users/:id/suspend': {
        action: 'user.suspend',
        run: () =>
          as(support.cookie)
            .post(`/v1/admin/users/${target.userId}/suspend`)
            .send({ reason: 'audit' })
            .expect(204),
      },
      'POST /v1/admin/users/:id/reactivate': {
        action: 'user.reactivate',
        run: () =>
          as(support.cookie)
            .post(`/v1/admin/users/${target.userId}/reactivate`)
            .send({ reason: 'audit' })
            .expect(204),
      },
      'DELETE /v1/admin/users/:id': {
        action: 'user.schedule_deletion',
        run: () =>
          as(superAdmin.cookie)
            .delete(`/v1/admin/users/${target.userId}`)
            .send({ reason: 'audit' })
            .expect(204),
      },
      'PATCH /v1/admin/reports/:id': {
        action: 'report.update',
        run: () =>
          as(support.cookie)
            .patch(`/v1/admin/reports/${report.body.id}`)
            .send({ status: 'IN_REVIEW' })
            .expect(200),
      },
      'PUT /v1/admin/config/:key': {
        action: 'config.update',
        run: () =>
          as(superAdmin.cookie)
            .put('/v1/admin/config/features.memoryFilms')
            .send({ value: true })
            .expect(200),
      },
      'POST /v1/admin/admins': {
        action: 'admin.create',
        run: async () => {
          const r = await as(superAdmin.cookie)
            .post('/v1/admin/admins')
            .send({ email: uniqueEmail('g'), displayName: 'G', role: 'SUPPORT' })
            .expect(201);
          invited = r.body.admin.id;
        },
      },
      'PATCH /v1/admin/admins/:id': {
        action: 'admin.update',
        run: () =>
          as(superAdmin.cookie)
            .patch(`/v1/admin/admins/${victim.id}`)
            .send({ role: 'SUPPORT' })
            .expect(200),
      },
      'POST /v1/admin/admins/:id/reset': {
        action: 'admin.reset',
        run: () => as(superAdmin.cookie).post(`/v1/admin/admins/${invited}/reset`).expect(200),
      },
    };

    // Every non-GET route mounted under /v1/admin must appear above.
    const router = (
      ctx.app.getHttpAdapter().getInstance() as {
        router: { stack: { route?: { path: string; methods: Record<string, boolean> } }[] };
      }
    ).router;
    const mounted = router.stack
      .flatMap((l) =>
        l.route
          ? Object.keys(l.route.methods).map((m) => `${m.toUpperCase()} ${l.route!.path}`)
          : [],
      )
      .filter((r) => r.includes('/v1/admin') && !r.startsWith('GET '));
    expect(mounted.sort()).toEqual(Object.keys(mutations).sort());

    for (const [route, m] of Object.entries(mutations)) {
      const before = await ctx.prisma.adminAuditLog.findFirst({
        orderBy: { id: 'desc' },
        select: { id: true },
      });
      await m.run();
      const rows = await ctx.prisma.adminAuditLog.findMany({
        where: { id: { gt: before?.id ?? 0n } },
        select: { action: true, ipHash: true },
      });
      expect(
        rows.map((r) => r.action),
        route,
      ).toContain(m.action);
      expect(rows.every((r) => r.ipHash && !r.ipHash.includes('.'))).toBe(true);
    }

    const log = adminAuditListSchema.parse(
      (await as(superAdmin.cookie).get('/v1/admin/audit-log?action=user.&limit=5').expect(200))
        .body,
    );
    expect(log.items.every((i) => i.action.startsWith('user.'))).toBe(true);
    expect(log.items[0]!.metadata.reason).toBe('audit');
    expect(await auditCount()).toBeGreaterThan(20);
  });

  it('never returns diary content, key material or storage keys to admins', async () => {
    const { a, spaceId } = await pairCouple(ctx);
    const marker = Buffer.from('LIMY-SECRET-DIARY-CONTENT-MARKER');
    const entryId = randomUUID();
    await ctx.prisma.entry.create({
      data: {
        id: entryId,
        authorId: a.userId,
        scope: 'SHARED',
        coupleSpaceId: spaceId,
        occurredOn: new Date('2026-11-05'),
        ciphertext: marker,
        wrappedDek: marker,
        wrapKeyVersion: 1,
      },
    });
    await ctx.prisma.comment.create({
      data: { id: randomUUID(), entryId, authorId: a.userId, ciphertext: marker },
    });
    await ctx.prisma.media.create({
      data: {
        id: randomUUID(),
        ownerId: a.userId,
        entryId,
        objectKey: 'm/LIMYOBJECTKEYMARKER',
        thumbKey: 't/LIMYTHUMBKEYMARKER',
        byteSize: 1000,
        thumbSize: 100,
        status: 'READY',
        readyAt: new Date(),
      },
    });

    const keys = await ctx.prisma.userKeys.findUniqueOrThrow({ where: { userId: a.userId } });
    const member = await ctx.prisma.coupleMember.findFirstOrThrow({ where: { userId: a.userId } });
    const secrets = [
      marker,
      keys.umkWrappedByPass,
      keys.privateKeyWrapped,
      keys.publicKey,
      keys.kdfSalt,
      member.wrappedCsk!,
    ]
      .flatMap((b) => {
        const buf = Buffer.from(b);
        return [buf.toString('base64url'), buf.toString('base64'), buf.toString('hex')];
      })
      .concat([
        marker.toString(),
        'LIMYOBJECTKEYMARKER',
        'LIMYTHUMBKEYMARKER',
        keys.umkVerifierHash,
      ]);

    const urls = [
      '/v1/admin/users',
      `/v1/admin/users/${a.userId}`,
      '/v1/admin/couples',
      `/v1/admin/couples/${spaceId}`,
      '/v1/admin/reports',
      '/v1/admin/stats/overview',
      '/v1/admin/stats/storage',
      '/v1/admin/system',
      '/v1/admin/config',
      '/v1/admin/audit-log?limit=100',
      '/v1/admin/admins',
      '/v1/admin/auth/me',
    ];
    const parsers = [
      adminUserListResponseSchema,
      adminUserDetailSchema,
      adminCoupleListResponseSchema,
      adminCoupleDetailSchema,
      adminReportListResponseSchema,
      adminOverviewSchema,
      adminStorageSchema,
      adminSystemSchema,
      adminConfigListSchema,
      adminAuditListSchema,
      adminAccountListSchema,
      adminMeSchema,
    ];
    for (const [i, url] of urls.entries()) {
      const res = await as(superAdmin.cookie).get(url).expect(200);
      parsers[i]!.parse(res.body);
      const json = JSON.stringify(res.body);
      for (const s of secrets)
        expect(json.includes(s), `${url} leaks ${s.slice(0, 12)}…`).toBe(false);
      const bad = keysOf(res.body).filter((k) => ADMIN_FORBIDDEN_FIELD_PATTERN.test(k));
      expect(bad, url).toEqual([]);
    }
    const storage = adminStorageSchema.parse(
      (await as(analyst.cookie).get('/v1/admin/stats/storage').expect(200)).body,
    );
    expect(storage.topUsers).toBeNull(); // analysts see aggregates only
    expect(storage.totalBytes).toBeGreaterThanOrEqual(1100);
  });
});
