import { randomBytes, randomUUID } from 'node:crypto';

import { createUploadsResponseSchema } from '@limy/contracts';

import { StorageService } from '../src/media/storage.service.js';
import { AccountDeletionService } from '../src/users/account-deletion.service.js';
import {
  createTestApp,
  pairCouple,
  PASSWORD,
  resetDb,
  verifiedUserWithKeys,
  type TestContext,
} from './helpers.js';

let ctx: TestContext;
beforeAll(async () => {
  ctx = await createTestApp();
  await resetDb(ctx.prisma);
});
afterAll(async () => {
  await ctx.app.close();
});

type Person = Awaited<ReturnType<typeof verifiedUserWithKeys>>;

/** Upload one (opaque) photo object pair; returns the storage keys. */
async function uploadPhoto(p: Person): Promise<string[]> {
  const id = randomUUID();
  const res = createUploadsResponseSchema.parse(
    (
      await ctx
        .http()
        .post('/v1/media/uploads')
        .set(p.auth)
        .send({ items: [{ id, byteSize: 3000, thumbSize: 500 }] })
        .expect(201)
    ).body,
  );
  const t = res.items[0]!;
  expect((await fetch(t.putUrl, { method: 'PUT', body: randomBytes(3000) })).status).toBe(200);
  expect((await fetch(t.thumbPutUrl, { method: 'PUT', body: randomBytes(500) })).status).toBe(200);
  const row = await ctx.prisma.media.findUniqueOrThrow({ where: { id } });
  return [row.objectKey, row.thumbKey];
}

const entry = (authorId: string, spaceId?: string) => ({
  id: randomUUID(),
  authorId,
  scope: spaceId ? ('SHARED' as const) : ('PERSONAL' as const),
  coupleSpaceId: spaceId ?? null,
  occurredOn: new Date('2026-11-10'),
  ciphertext: randomBytes(40),
  wrappedDek: randomBytes(72),
  wrapKeyVersion: 1,
});

describe('deleting your own account', () => {
  it('needs the password, then removes the account, its photos and every session at once', async () => {
    const p = await verifiedUserWithKeys(ctx);
    const keys = await uploadPhoto(p);
    const storage = ctx.app.get(StorageService);
    expect(await storage.size(keys[0]!)).toBe(3000);

    await ctx.http().delete('/v1/me').set(p.auth).send({}).expect(401);
    await ctx.http().delete('/v1/me').set(p.auth).send({ password: 'wrong password!' }).expect(401);
    await ctx.http().delete('/v1/me').set(p.auth).send({ password: PASSWORD }).expect(204);

    expect(await ctx.prisma.user.findUnique({ where: { id: p.userId } })).toBeNull();
    expect(await ctx.prisma.userKeys.findUnique({ where: { userId: p.userId } })).toBeNull();
    for (const k of keys) expect(await storage.size(k)).toBeNull();
    await ctx.http().get('/v1/me').set(p.auth).expect(401);
    const login = await ctx
      .http()
      .post('/v1/auth/login')
      .send({ email: p.email, password: PASSWORD, device: { platform: 'IOS' } });
    expect(login.status).toBe(401);
    expect(ctx.outbox.sent.at(-1)).toMatchObject({
      to: p.email,
      subject: 'Your Limy account is deleted',
    });
    // The address can be used again.
    await ctx
      .http()
      .post('/v1/auth/signup')
      .send({
        email: p.email,
        password: PASSWORD,
        displayName: 'Again',
        device: { platform: 'WEB' },
      })
      .expect(201);
  });

  it('asks Google-only accounts to have signed in recently', async () => {
    const p = await verifiedUserWithKeys(ctx);
    await ctx.prisma.user.update({ where: { id: p.userId }, data: { passwordHash: null } });
    await ctx.prisma.session.updateMany({
      where: { userId: p.userId },
      data: { createdAt: new Date(Date.now() - 11 * 60_000) },
    });
    const res = await ctx.http().delete('/v1/me').set(p.auth).send({}).expect(403);
    expect(res.body.error.code).toBe('REAUTH_REQUIRED');
    await ctx.prisma.session.updateMany({
      where: { userId: p.userId },
      data: { createdAt: new Date() },
    });
    await ctx.http().delete('/v1/me').set(p.auth).send({}).expect(204);
    expect(await ctx.prisma.user.findUnique({ where: { id: p.userId } })).toBeNull();
  });

  it('leaves the couple space: the partner keeps their memories, mine and my notes go', async () => {
    const { a, b, spaceId } = await pairCouple(ctx);
    const mine = entry(a.userId, spaceId);
    const theirs = entry(b.userId, spaceId);
    await ctx.prisma.entry.createMany({ data: [mine, theirs, entry(a.userId)] });
    await ctx.prisma.comment.createMany({
      data: [
        { id: randomUUID(), entryId: theirs.id, authorId: a.userId, ciphertext: randomBytes(30) },
        { id: randomUUID(), entryId: theirs.id, authorId: b.userId, ciphertext: randomBytes(30) },
        { id: randomUUID(), entryId: mine.id, authorId: b.userId, ciphertext: randomBytes(30) },
      ],
    });
    await ctx.prisma.reaction.create({
      data: { entryId: theirs.id, userId: a.userId, kind: 'heart' },
    });

    await ctx.http().delete('/v1/me').set(a.auth).send({ password: PASSWORD }).expect(204);

    expect(await ctx.prisma.entry.findUnique({ where: { id: mine.id } })).toBeNull();
    expect(await ctx.prisma.entry.findUnique({ where: { id: theirs.id } })).not.toBeNull();
    expect(await ctx.prisma.entry.count({ where: { authorId: a.userId } })).toBe(0);
    expect(await ctx.prisma.comment.count({ where: { authorId: a.userId } })).toBe(0);
    expect(await ctx.prisma.comment.count({ where: { entryId: theirs.id } })).toBe(1);
    expect(await ctx.prisma.reaction.count({ where: { userId: a.userId } })).toBe(0);
    const space = await ctx.prisma.coupleSpace.findUniqueOrThrow({ where: { id: spaceId } });
    expect(space.status).toBe('ACTIVE');
    expect(space.needsKeyRotation).toBe(true); // b's app renews the key before inviting anyone
    const shared = await ctx.http().get('/v1/entries?scope=SHARED').set(b.auth).expect(200);
    expect(shared.body.items.map((e: { id: string }) => e.id)).toEqual([theirs.id]);
  });
});

describe('scheduled deletion', () => {
  it('purges only accounts that are pending and due', async () => {
    const due = await verifiedUserWithKeys(ctx);
    const later = await verifiedUserWithKeys(ctx);
    const active = await verifiedUserWithKeys(ctx);
    const keys = await uploadPhoto(due);
    const now = new Date();
    await ctx.prisma.user.update({
      where: { id: due.userId },
      data: {
        status: 'PENDING_DELETION',
        deletionRequestedAt: now,
        deletionDueAt: new Date(now.getTime() - 1000),
      },
    });
    await ctx.prisma.user.update({
      where: { id: later.userId },
      data: {
        status: 'PENDING_DELETION',
        deletionRequestedAt: now,
        deletionDueAt: new Date(now.getTime() + 7 * 86_400_000),
      },
    });
    await ctx.prisma.user.update({ where: { id: active.userId }, data: { deletionDueAt: now } });
    const deletion = ctx.app.get(AccountDeletionService);

    expect(await deletion.purgeDue(now)).toBe(1);
    expect(await ctx.prisma.user.findUnique({ where: { id: due.userId } })).toBeNull();
    expect(await ctx.prisma.user.findUnique({ where: { id: later.userId } })).not.toBeNull();
    expect(await ctx.prisma.user.findUnique({ where: { id: active.userId } })).not.toBeNull();
    for (const k of keys) expect(await ctx.app.get(StorageService).size(k)).toBeNull();
    expect(await deletion.purgeDue(new Date(now.getTime() + 8 * 86_400_000))).toBe(1);
    expect(await deletion.purge(active.userId)).toBe(false);
  });
});
