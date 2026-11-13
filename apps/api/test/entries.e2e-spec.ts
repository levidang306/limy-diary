import { randomUUID } from 'node:crypto';

import { entryListResponseSchema, entrySchema, type EntryPayload } from '@limy/contracts';

import { createTestApp, resetDb, testCrypto, userWithKeys, type TestContext } from './helpers.js';

let ctx: TestContext;
beforeAll(async () => {
  ctx = await createTestApp();
  await resetDb(ctx.prisma);
});
afterAll(async () => {
  await ctx.app.close();
});

type Writer = Awaited<ReturnType<typeof userWithKeys>>;

/** Encrypt exactly like the app: per-entry DEK seals the payload; UMK wraps the DEK. */
async function encryptEntry(w: Writer, id: string, payload: EntryPayload) {
  const c = await testCrypto();
  const dek = c.randomKey();
  return {
    ciphertext: c.toB64(c.sealJson(dek, payload, { type: 'entry', id, keyVersion: 1 })),
    wrappedDek: c.toB64(c.wrapKey(w.umk, dek, { type: 'entry-dek', id, keyVersion: 1 })),
  };
}

async function decryptEntry(w: Writer, e: { id: string; ciphertext: string; wrappedDek: string }) {
  const c = await testCrypto();
  const dek = c.unwrapKey(w.umk, c.fromB64(e.wrappedDek), {
    type: 'entry-dek',
    id: e.id,
    keyVersion: 1,
  });
  return c.openJson<EntryPayload>(dek, c.fromB64(e.ciphertext), {
    type: 'entry',
    id: e.id,
    keyVersion: 1,
  });
}

async function write(
  w: Writer,
  opts: { occurredOn?: string; status?: 'DRAFT' | 'PUBLISHED'; body?: string } = {},
) {
  const id = randomUUID();
  const enc = await encryptEntry(w, id, {
    v: 1,
    body: opts.body ?? 'Hôm nay trời đẹp 🌸',
    mood: 'great',
  });
  const res = await ctx
    .http()
    .post('/v1/entries')
    .set(w.auth)
    .send({
      id,
      scope: 'PERSONAL',
      status: opts.status ?? 'PUBLISHED',
      occurredOn: opts.occurredOn ?? '2026-11-13',
      ...enc,
      wrapKeyVersion: 1,
    })
    .expect(201);
  return entrySchema.parse(res.body);
}

describe('personal entries', () => {
  it('stores ciphertext the server cannot read and round-trips it byte for byte', async () => {
    const w = await userWithKeys(ctx);
    const created = await write(w, { body: 'secret thoughts about Minh' });
    const row = await ctx.prisma.entry.findUniqueOrThrow({ where: { id: created.id } });
    expect(Buffer.from(row.ciphertext).toString('utf8')).not.toContain('secret');
    const fetched = entrySchema.parse(
      (await ctx.http().get(`/v1/entries/${created.id}`).set(w.auth).expect(200)).body,
    );
    expect((await decryptEntry(w, fetched)).body).toBe('secret thoughts about Minh');
  });

  it('requires diary keys before writing', async () => {
    const { signup } = await import('./helpers.js');
    const s = await signup(ctx);
    const res = await ctx
      .http()
      .post('/v1/entries')
      .set({ Authorization: `Bearer ${s.accessToken}` })
      .send({
        id: randomUUID(),
        scope: 'PERSONAL',
        status: 'PUBLISHED',
        occurredOn: '2026-11-13',
        ciphertext: 'A'.repeat(100),
        wrappedDek: 'A'.repeat(98),
        wrapKeyVersion: 1,
      })
      .expect(404);
    expect(res.body.error.code).toBe('KEYS_NOT_SET');
  });

  it('rejects shared scope (until couple spaces exist) and malformed blobs', async () => {
    const w = await userWithKeys(ctx);
    const id = randomUUID();
    const enc = await encryptEntry(w, id, { v: 1, body: 'x' });
    const base = { id, status: 'PUBLISHED', occurredOn: '2026-11-13', ...enc, wrapKeyVersion: 1 };
    await ctx
      .http()
      .post('/v1/entries')
      .set(w.auth)
      .send({ ...base, scope: 'SHARED' })
      .expect(422);
    await ctx
      .http()
      .post('/v1/entries')
      .set(w.auth)
      .send({ ...base, scope: 'PERSONAL', wrappedDek: 'short' })
      .expect(422);
    await ctx
      .http()
      .post('/v1/entries')
      .set(w.auth)
      .send({ ...base, scope: 'PERSONAL', occurredOn: '13/11/2026' })
      .expect(422);
  });

  it('create is idempotent for a retried upload, but an id can never be reused', async () => {
    const w = await userWithKeys(ctx);
    const id = randomUUID();
    const enc = await encryptEntry(w, id, { v: 1, body: 'retry me' });
    const body = {
      id,
      scope: 'PERSONAL',
      status: 'PUBLISHED',
      occurredOn: '2026-11-13',
      ...enc,
      wrapKeyVersion: 1,
    };
    await ctx.http().post('/v1/entries').set(w.auth).send(body).expect(201);
    await ctx.http().post('/v1/entries').set(w.auth).send(body).expect(201);
    const other = await encryptEntry(w, id, { v: 1, body: 'different' });
    await ctx
      .http()
      .post('/v1/entries')
      .set(w.auth)
      .send({ ...body, ...other })
      .expect(409);
    expect(await ctx.prisma.entry.count({ where: { id } })).toBe(1);
  });

  it('lists newest first with keyset pagination and date filters; drafts are separate', async () => {
    const w = await userWithKeys(ctx);
    const days = ['2026-10-01', '2026-10-15', '2026-11-01', '2026-11-02', '2026-11-03'];
    for (const d of days) await write(w, { occurredOn: d });
    await write(w, { occurredOn: '2026-11-04', status: 'DRAFT' });

    const p1 = entryListResponseSchema.parse(
      (await ctx.http().get('/v1/entries?limit=2').set(w.auth).expect(200)).body,
    );
    expect(p1.items.map((e) => e.occurredOn)).toEqual(['2026-11-03', '2026-11-02']);
    const p2 = entryListResponseSchema.parse(
      (await ctx.http().get(`/v1/entries?limit=2&cursor=${p1.nextCursor}`).set(w.auth).expect(200))
        .body,
    );
    expect(p2.items.map((e) => e.occurredOn)).toEqual(['2026-11-01', '2026-10-15']);
    const p3 = entryListResponseSchema.parse(
      (await ctx.http().get(`/v1/entries?limit=2&cursor=${p2.nextCursor}`).set(w.auth).expect(200))
        .body,
    );
    expect(p3.items.map((e) => e.occurredOn)).toEqual(['2026-10-01']);
    expect(p3.nextCursor).toBeNull();

    const october = entryListResponseSchema.parse(
      (await ctx.http().get('/v1/entries?from=2026-10-01&to=2026-10-31').set(w.auth)).body,
    );
    expect(october.items).toHaveLength(2);
    const drafts = entryListResponseSchema.parse(
      (await ctx.http().get('/v1/entries?status=DRAFT').set(w.auth)).body,
    );
    expect(drafts.items.map((e) => e.occurredOn)).toEqual(['2026-11-04']);

    const daysRes = (
      await ctx.http().get('/v1/entries/days?from=2026-11-01&to=2026-11-30').set(w.auth).expect(200)
    ).body;
    expect(daysRes.days).toEqual([
      { date: '2026-11-01', count: 1 },
      { date: '2026-11-02', count: 1 },
      { date: '2026-11-03', count: 1 },
    ]);
  });

  it('updates with optimistic concurrency', async () => {
    const w = await userWithKeys(ctx);
    const e = await write(w, { status: 'DRAFT' });
    const enc = await encryptEntry(w, e.id, { v: 1, body: 'edited' });
    const v2 = entrySchema.parse(
      (
        await ctx
          .http()
          .patch(`/v1/entries/${e.id}`)
          .set(w.auth)
          .send({ revision: 1, ciphertext: enc.ciphertext, status: 'PUBLISHED' })
          .expect(200)
      ).body,
    );
    expect(v2).toMatchObject({ revision: 2, status: 'PUBLISHED' });
    // A second device still holding revision 1:
    const stale = await ctx
      .http()
      .patch(`/v1/entries/${e.id}`)
      .set(w.auth)
      .send({ revision: 1, occurredOn: '2026-01-01' })
      .expect(409);
    expect(stale.body.error.code).toBe('REVISION_CONFLICT');
    await ctx.http().patch(`/v1/entries/${e.id}`).set(w.auth).send({ revision: 2 }).expect(422);
  });

  it('moves entries to Recently deleted, restores them, and purges on request or after 30 days', async () => {
    const w = await userWithKeys(ctx);
    const a = await write(w);
    const b = await write(w);
    await ctx.http().delete(`/v1/entries/${a.id}`).set(w.auth).expect(204);
    await ctx.http().delete(`/v1/entries/${a.id}`).set(w.auth).expect(204); // idempotent
    const list = entryListResponseSchema.parse(
      (await ctx.http().get('/v1/entries').set(w.auth)).body,
    );
    expect(list.items.map((e) => e.id)).toEqual([b.id]);
    const trash = entryListResponseSchema.parse(
      (await ctx.http().get('/v1/entries?deleted=true').set(w.auth)).body,
    );
    expect(trash.items.map((e) => e.id)).toEqual([a.id]);
    expect(
      (
        await ctx
          .http()
          .patch(`/v1/entries/${a.id}`)
          .set(w.auth)
          .send({ revision: 2, status: 'DRAFT' })
          .expect(409)
      ).body.error.code,
    ).toBe('ENTRY_DELETED');

    const restored = entrySchema.parse(
      (await ctx.http().post(`/v1/entries/${a.id}/restore`).set(w.auth).expect(200)).body,
    );
    expect(restored.deletedAt).toBeNull();

    // Purge only works from the trash.
    await ctx.http().post(`/v1/entries/${b.id}/purge`).set(w.auth).expect(404);
    await ctx.http().delete(`/v1/entries/${b.id}`).set(w.auth).expect(204);
    await ctx.http().post(`/v1/entries/${b.id}/purge`).set(w.auth).expect(204);
    expect(await ctx.prisma.entry.count({ where: { id: b.id } })).toBe(0);

    // Automatic purge after the retention period.
    await ctx.http().delete(`/v1/entries/${a.id}`).set(w.auth).expect(204);
    await ctx.prisma.entry.update({
      where: { id: a.id },
      data: { deletedAt: new Date(Date.now() - 31 * 86_400_000) },
    });
    const { EntriesService } = await import('../src/entries/entries.service.js');
    expect(await ctx.app.get(EntriesService).purgeExpired()).toBeGreaterThanOrEqual(1);
    expect(await ctx.prisma.entry.count({ where: { id: a.id } })).toBe(0);
  });

  it('resetting diary keys deletes the personal entries they protected', async () => {
    const w = await userWithKeys(ctx);
    await write(w);
    await ctx.http().delete('/v1/keys').set(w.auth).send({ confirm: 'RESET MY DIARY' }).expect(204);
    expect(await ctx.prisma.entry.count({ where: { authorId: w.userId } })).toBe(0);
  });
});

describe('access control matrix (owner vs. another user)', () => {
  it('another user can never see, change, delete, restore or purge your entries', async () => {
    const owner = await userWithKeys(ctx);
    const stranger = await userWithKeys(ctx);
    const e = await write(owner);
    const trashed = await write(owner);
    await ctx.http().delete(`/v1/entries/${trashed.id}`).set(owner.auth).expect(204);

    const s = stranger.auth;
    await ctx.http().get(`/v1/entries/${e.id}`).set(s).expect(404);
    await ctx
      .http()
      .patch(`/v1/entries/${e.id}`)
      .set(s)
      .send({ revision: 1, status: 'DRAFT' })
      .expect(404);
    await ctx.http().delete(`/v1/entries/${e.id}`).set(s).expect(404);
    await ctx.http().post(`/v1/entries/${trashed.id}/restore`).set(s).expect(404);
    await ctx.http().post(`/v1/entries/${trashed.id}/purge`).set(s).expect(404);
    // Can't hijack the id either.
    const enc = await encryptEntry(stranger, e.id, { v: 1, body: 'mine now' });
    await ctx
      .http()
      .post('/v1/entries')
      .set(s)
      .send({
        id: e.id,
        scope: 'PERSONAL',
        status: 'PUBLISHED',
        occurredOn: '2026-11-13',
        ...enc,
        wrapKeyVersion: 1,
      })
      .expect(409);

    for (const q of ['', '?status=DRAFT', '?deleted=true']) {
      const list = entryListResponseSchema.parse(
        (await ctx.http().get(`/v1/entries${q}`).set(s)).body,
      );
      expect(list.items.some((x) => x.authorId === owner.userId)).toBe(false);
    }
    const days = (await ctx.http().get('/v1/entries/days?from=2026-01-01&to=2026-12-31').set(s))
      .body;
    expect(days.days).toEqual([]);

    // Owner's data untouched.
    const still = entrySchema.parse(
      (await ctx.http().get(`/v1/entries/${e.id}`).set(owner.auth).expect(200)).body,
    );
    expect(still.revision).toBe(1);
    await ctx.http().get('/v1/entries').expect(401);
  });
});
