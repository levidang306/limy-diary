import { randomUUID } from 'node:crypto';

import {
  commentListResponseSchema,
  coupleEntryKeysResponseSchema,
  coupleSpaceResponseSchema,
  entryListResponseSchema,
  entrySchema,
  inviteInfoSchema,
  type EntryPayload,
} from '@limy/contracts';
import { createCoupleCrypto, type CoupleCrypto, type LimyCrypto } from '@limy/crypto';

import { createTestApp, resetDb, testCrypto, userWithKeys, type TestContext } from './helpers.js';

let ctx: TestContext;
let c: LimyCrypto;
let cc: CoupleCrypto;

beforeAll(async () => {
  ctx = await createTestApp();
  await resetDb(ctx.prisma);
  c = await testCrypto();
  cc = createCoupleCrypto(c);
});
afterAll(async () => {
  await ctx.app.close();
});

type Person = Awaited<ReturnType<typeof userWithKeys>>;

async function person(): Promise<Person> {
  const p = await userWithKeys(ctx);
  await ctx
    .http()
    .post('/v1/auth/verify-email')
    .send({ token: ctx.outbox.tokenFor(p.email, /Confirm your email/) })
    .expect(204);
  return p;
}

/** Two verified people sharing a space; returns the CSK as the app would hold it. */
async function couple() {
  const a = await person();
  const b = await person();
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

const sharedDekCtx = (id: string, v: number) => ({ type: 'entry-dek-shared', id, keyVersion: v });
const personalDekCtx = (id: string) => ({ type: 'entry-dek', id, keyVersion: 1 });
const entryCtx = (id: string) => ({ type: 'entry', id, keyVersion: 1 });

async function writeShared(
  p: Person,
  spaceId: string,
  csk: Uint8Array,
  opts: { status?: 'DRAFT' | 'PUBLISHED'; body?: string; version?: number } = {},
) {
  const id = randomUUID();
  const dek = c.randomKey();
  const version = opts.version ?? 1;
  const res = await ctx
    .http()
    .post('/v1/entries')
    .set(p.auth)
    .send({
      id,
      scope: 'SHARED',
      coupleSpaceId: spaceId,
      status: opts.status ?? 'PUBLISHED',
      occurredOn: '2026-11-13',
      ciphertext: c.toB64(
        c.sealJson(
          dek,
          { v: 1, body: opts.body ?? 'Our day at the lake' } satisfies EntryPayload,
          entryCtx(id),
        ),
      ),
      wrappedDek: c.toB64(c.wrapKey(csk, dek, sharedDekCtx(id, version))),
      wrapKeyVersion: version,
    });
  return { id, dek, res };
}

async function writePersonal(p: Person, body = 'my private thoughts') {
  const id = randomUUID();
  const dek = c.randomKey();
  await ctx
    .http()
    .post('/v1/entries')
    .set(p.auth)
    .send({
      id,
      scope: 'PERSONAL',
      status: 'PUBLISHED',
      occurredOn: '2026-11-13',
      ciphertext: c.toB64(c.sealJson(dek, { v: 1, body }, entryCtx(id))),
      wrappedDek: c.toB64(c.wrapKey(p.umk, dek, personalDekCtx(id))),
      wrapKeyVersion: 1,
    })
    .expect(201);
  return { id, dek };
}

const list = async (p: Person, q: string) =>
  entryListResponseSchema.parse(
    (await ctx.http().get(`/v1/entries?${q}`).set(p.auth).expect(200)).body,
  ).items;

describe('shared entries', () => {
  it('both partners read a shared entry; only the author changes it', async () => {
    const { a, b, spaceId, csk } = await couple();
    const { id, res } = await writeShared(a, spaceId, csk);
    expect(res.status).toBe(201);

    const forB = entrySchema.parse(
      (await ctx.http().get(`/v1/entries/${id}`).set(b.auth).expect(200)).body,
    );
    const dek = c.unwrapKey(csk, c.fromB64(forB.wrappedDek), sharedDekCtx(id, 1));
    expect(c.openJson<EntryPayload>(dek, c.fromB64(forB.ciphertext), entryCtx(id)).body).toBe(
      'Our day at the lake',
    );
    expect((await list(b, 'scope=SHARED')).map((e) => e.id)).toEqual([id]);

    await ctx
      .http()
      .patch(`/v1/entries/${id}`)
      .set(b.auth)
      .send({ revision: 1, occurredOn: '2026-01-01' })
      .expect(404);
    await ctx.http().delete(`/v1/entries/${id}`).set(b.auth).expect(404);
    await ctx
      .http()
      .patch(`/v1/entries/${id}`)
      .set(a.auth)
      .send({ revision: 1, occurredOn: '2026-11-12' })
      .expect(200);
  });

  it('needs the caller’s own space and the current key version', async () => {
    const { a, spaceId, csk } = await couple();
    const other = await couple();
    expect((await writeShared(a, other.spaceId, other.csk)).res.status).toBe(404);
    const stale = await writeShared(a, spaceId, csk, { version: 2 });
    expect(stale.res.body.error.code).toBe('STALE_KEY_VERSION');
    const loner = await person();
    expect((await writeShared(loner, spaceId, csk)).res.body.error.code).toBe('NO_COUPLE');
  });

  it('shared drafts and deleted shared entries stay the author’s alone', async () => {
    const { a, b, spaceId, csk } = await couple();
    const draft = await writeShared(a, spaceId, csk, { status: 'DRAFT' });
    const gone = await writeShared(a, spaceId, csk);
    await ctx.http().delete(`/v1/entries/${gone.id}`).set(a.auth).expect(204);

    await ctx.http().get(`/v1/entries/${draft.id}`).set(b.auth).expect(404);
    await ctx.http().get(`/v1/entries/${gone.id}`).set(b.auth).expect(404);
    expect(await list(b, 'scope=SHARED')).toEqual([]);
    expect(await list(b, 'scope=SHARED&status=DRAFT')).toEqual([]);
    expect(await list(b, 'scope=ALL&deleted=true')).toEqual([]);
    expect((await list(a, 'scope=SHARED&status=DRAFT')).map((e) => e.id)).toEqual([draft.id]);
  });
});

describe('partner isolation for personal entries (the core privacy promise)', () => {
  it('a partner can never see, change or react to a personal entry', async () => {
    const { a, b } = await couple();
    const personal = await writePersonal(a);
    const stranger = await person();

    for (const viewer of [b, stranger]) {
      await ctx.http().get(`/v1/entries/${personal.id}`).set(viewer.auth).expect(404);
      for (const scope of ['PERSONAL', 'SHARED', 'ALL']) {
        expect((await list(viewer, `scope=${scope}`)).some((e) => e.id === personal.id)).toBe(
          false,
        );
      }
      const days = (
        await ctx
          .http()
          .get('/v1/entries/days?from=2026-11-01&to=2026-11-30&scope=ALL')
          .set(viewer.auth)
      ).body;
      expect(days.days).toEqual([]);
      await ctx
        .http()
        .patch(`/v1/entries/${personal.id}`)
        .set(viewer.auth)
        .send({ revision: 1, status: 'DRAFT' })
        .expect(404);
      await ctx
        .http()
        .put(`/v1/entries/${personal.id}/reactions/heart`)
        .set(viewer.auth)
        .expect(404);
      await ctx.http().get(`/v1/entries/${personal.id}/comments`).set(viewer.auth).expect(404);
    }
  });

  it('a stranger in another couple sees nothing of ours', async () => {
    const { a, spaceId, csk } = await couple();
    const shared = await writeShared(a, spaceId, csk);
    const other = await couple();
    await ctx.http().get(`/v1/entries/${shared.id}`).set(other.b.auth).expect(404);
    expect(await list(other.b, 'scope=SHARED')).toEqual([]);
    await ctx.http().put(`/v1/entries/${shared.id}/reactions/heart`).set(other.b.auth).expect(404);
  });
});

describe('sharing a personal entry', () => {
  it('share re-wraps the key only; unshare takes it back and clears reactions and comments', async () => {
    const { a, b, spaceId, csk } = await couple();
    const { id, dek } = await writePersonal(a, 'I want Linh to read this');
    await ctx
      .http()
      .post(`/v1/entries/${id}/share`)
      .set(b.auth)
      .send({
        revision: 1,
        coupleSpaceId: spaceId,
        wrappedDek: c.toB64(c.wrapKey(csk, dek, sharedDekCtx(id, 1))),
        wrapKeyVersion: 1,
      })
      .expect(404);

    const shared = entrySchema.parse(
      (
        await ctx
          .http()
          .post(`/v1/entries/${id}/share`)
          .set(a.auth)
          .send({
            revision: 1,
            coupleSpaceId: spaceId,
            wrappedDek: c.toB64(c.wrapKey(csk, dek, sharedDekCtx(id, 1))),
            wrapKeyVersion: 1,
          })
          .expect(200)
      ).body,
    );
    expect(shared).toMatchObject({ scope: 'SHARED', coupleSpaceId: spaceId, revision: 2 });
    const forB = entrySchema.parse(
      (await ctx.http().get(`/v1/entries/${id}`).set(b.auth).expect(200)).body,
    );
    const bDek = c.unwrapKey(csk, c.fromB64(forB.wrappedDek), sharedDekCtx(id, 1));
    expect(c.openJson<EntryPayload>(bDek, c.fromB64(forB.ciphertext), entryCtx(id)).body).toBe(
      'I want Linh to read this',
    );

    await ctx.http().put(`/v1/entries/${id}/reactions/heart`).set(b.auth).expect(204);
    await ctx
      .http()
      .post(`/v1/entries/${id}/comments`)
      .set(b.auth)
      .send({
        id: randomUUID(),
        ciphertext: c.toB64(
          c.sealJson(
            bDek,
            { v: 1, text: 'love this' },
            { type: 'comment', id: 'x', keyVersion: 1 },
          ),
        ),
      })
      .expect(201);

    await ctx
      .http()
      .post(`/v1/entries/${id}/unshare`)
      .set(a.auth)
      .send({
        revision: 2,
        wrappedDek: c.toB64(c.wrapKey(a.umk, dek, personalDekCtx(id))),
        wrapKeyVersion: 1,
      })
      .expect(200);
    await ctx.http().get(`/v1/entries/${id}`).set(b.auth).expect(404);
    expect(await ctx.prisma.reaction.count({ where: { entryId: id } })).toBe(0);
    expect(await ctx.prisma.comment.count({ where: { entryId: id } })).toBe(0);
  });
});

describe('reactions and comments', () => {
  it('partners react and talk; comments are sealed with the entry key', async () => {
    const { a, b, spaceId, csk } = await couple();
    const { id, dek } = await writeShared(a, spaceId, csk);
    await ctx.http().put(`/v1/entries/${id}/reactions/heart`).set(b.auth).expect(204);
    await ctx.http().put(`/v1/entries/${id}/reactions/heart`).set(b.auth).expect(204); // idempotent
    await ctx.http().put(`/v1/entries/${id}/reactions/hug`).set(a.auth).expect(204);
    await ctx.http().put(`/v1/entries/${id}/reactions/thumbsdown`).set(b.auth).expect(422);
    let e = entrySchema.parse((await ctx.http().get(`/v1/entries/${id}`).set(a.auth)).body);
    expect(e.reactions).toEqual([
      { userId: b.userId, kind: 'heart' },
      { userId: a.userId, kind: 'hug' },
    ]);
    await ctx.http().delete(`/v1/entries/${id}/reactions/heart`).set(b.auth).expect(204);

    const commentId = randomUUID();
    const sealed = c.toB64(
      c.sealJson(
        dek,
        { v: 1, text: 'Mình nhớ hôm đó quá' },
        { type: 'comment', id: commentId, keyVersion: 1 },
      ),
    );
    await ctx
      .http()
      .post(`/v1/entries/${id}/comments`)
      .set(b.auth)
      .send({ id: commentId, ciphertext: sealed })
      .expect(201);
    const comments = commentListResponseSchema.parse(
      (await ctx.http().get(`/v1/entries/${id}/comments`).set(a.auth).expect(200)).body,
    ).items;
    expect(
      c.openJson<{ text: string }>(dek, c.fromB64(comments[0]!.ciphertext), {
        type: 'comment',
        id: commentId,
        keyVersion: 1,
      }).text,
    ).toBe('Mình nhớ hôm đó quá');
    e = entrySchema.parse((await ctx.http().get(`/v1/entries/${id}`).set(a.auth)).body);
    expect(e.commentCount).toBe(1);

    // Only the commenter edits; the commenter or the entry's author may remove.
    await ctx
      .http()
      .patch(`/v1/comments/${commentId}`)
      .set(a.auth)
      .send({ ciphertext: sealed })
      .expect(404);
    await ctx
      .http()
      .patch(`/v1/comments/${commentId}`)
      .set(b.auth)
      .send({ ciphertext: sealed })
      .expect(200);
    const stranger = await person();
    await ctx.http().delete(`/v1/comments/${commentId}`).set(stranger.auth).expect(404);
    await ctx.http().delete(`/v1/comments/${commentId}`).set(a.auth).expect(204);
    expect(
      commentListResponseSchema.parse(
        (await ctx.http().get(`/v1/entries/${id}/comments`).set(b.auth)).body,
      ).items,
    ).toEqual([]);
    expect(
      (await ctx.prisma.comment.findUniqueOrThrow({ where: { id: commentId } })).ciphertext.length,
    ).toBe(0);
  });
});

describe('push notifications', () => {
  it('tell the partner something happened — never what', async () => {
    const { a, b, spaceId, csk } = await couple();
    const token = `ExponentPushToken[${randomUUID().slice(0, 22)}]`;
    await ctx
      .http()
      .put('/v1/me/push-devices')
      .set(b.auth)
      .send({ token, platform: 'IOS' })
      .expect(204);
    await ctx
      .http()
      .put('/v1/me/push-devices')
      .set(b.auth)
      .send({ token: 'not-a-token', platform: 'IOS' })
      .expect(422);
    const before = ctx.push.sent.length;

    const { id, dek } = await writeShared(a, spaceId, csk, { body: 'TOP SECRET picnic plans' });
    const sent = ctx.push.sent.slice(before);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      to: token,
      title: 'Limy',
      body: 'Test shared a new memory 💌',
      data: { type: 'shared-memory', entryId: id },
    });
    expect(JSON.stringify(sent)).not.toMatch(/SECRET|picnic/);

    // Drafts don't notify; reactions don't notify.
    await writeShared(a, spaceId, csk, { status: 'DRAFT' });
    await ctx.http().put(`/v1/entries/${id}/reactions/heart`).set(a.auth).expect(204);
    expect(ctx.push.sent.length).toBe(before + 1);

    // A comment notifies the entry's author (not the commenter).
    const aToken = `ExponentPushToken[${randomUUID().slice(0, 22)}]`;
    await ctx
      .http()
      .put('/v1/me/push-devices')
      .set(a.auth)
      .send({ token: aToken, platform: 'ANDROID' })
      .expect(204);
    const cid = randomUUID();
    await ctx
      .http()
      .post(`/v1/entries/${id}/comments`)
      .set(b.auth)
      .send({
        id: cid,
        ciphertext: c.toB64(
          c.sealJson(
            dek,
            { v: 1, text: 'hidden words' },
            { type: 'comment', id: cid, keyVersion: 1 },
          ),
        ),
      })
      .expect(201);
    expect(ctx.push.sent.at(-1)).toMatchObject({
      to: aToken,
      body: 'Test left a note on a memory',
    });

    // Dead tokens are forgotten.
    ctx.push.dead.add(token);
    await writeShared(a, spaceId, csk);
    expect(await ctx.prisma.pushDevice.count({ where: { token } })).toBe(0);
  });
});

describe('leaving and renewing the couple key', () => {
  it('the leaver loses shared memories; the partner keeps them under a new key', async () => {
    const { a, b, spaceId, csk } = await couple();
    const fromA = await writeShared(a, spaceId, csk);
    const fromB = await writeShared(b, spaceId, csk);
    const bDraft = await writeShared(b, spaceId, csk, { status: 'DRAFT' });

    await ctx
      .http()
      .post('/v1/couples/current/leave')
      .set(b.auth)
      .send({ confirm: 'LEAVE' })
      .expect(204);
    await ctx.http().get(`/v1/entries/${fromA.id}`).set(b.auth).expect(404);
    await ctx.http().get(`/v1/entries/${fromB.id}`).set(b.auth).expect(404); // even their own shared ones
    expect(await list(b, 'scope=ALL')).toEqual([]);
    expect((await list(a, 'scope=SHARED')).map((e) => e.id).sort()).toEqual(
      [fromA.id, fromB.id].sort(),
    );

    // Renewal must cover every shared entry (incl. the leaver's draft).
    const keys = coupleEntryKeysResponseSchema.parse(
      (await ctx.http().get('/v1/couples/current/entry-keys').set(a.auth).expect(200)).body,
    );
    expect(keys.items.map((k) => k.entryId).sort()).toEqual([fromA.id, fromB.id, bDraft.id].sort());
    const next = c.randomKey();
    const rewraps = keys.items.map((k) => {
      const dek = c.unwrapKey(
        csk,
        c.fromB64(k.wrappedDek),
        sharedDekCtx(k.entryId, k.wrapKeyVersion),
      );
      return {
        entryId: k.entryId,
        wrappedDek: c.toB64(c.wrapKey(next, dek, sharedDekCtx(k.entryId, 2))),
      };
    });
    const body = {
      fromVersion: 1,
      wrappedCsk: c.toB64(cc.wrapCsk(a.umk, next, spaceId, a.userId, 2)),
    };
    const partial = await ctx
      .http()
      .post('/v1/couples/current/rotate-key')
      .set(a.auth)
      .send({ ...body, rewraps: rewraps.slice(1) })
      .expect(409);
    expect(partial.body.error.code).toBe('REWRAP_INCOMPLETE');
    const rotated = coupleSpaceResponseSchema.parse(
      (
        await ctx
          .http()
          .post('/v1/couples/current/rotate-key')
          .set(a.auth)
          .send({ ...body, rewraps })
          .expect(200)
      ).body,
    );
    expect(rotated.space.cskVersion).toBe(2);

    // A keeps reading everything with the new key; the old key no longer opens anything.
    const e = entrySchema.parse((await ctx.http().get(`/v1/entries/${fromB.id}`).set(a.auth)).body);
    expect(e.wrapKeyVersion).toBe(2);
    expect(() => c.unwrapKey(csk, c.fromB64(e.wrappedDek), sharedDekCtx(fromB.id, 2))).toThrow();
    expect(c.toB64(c.unwrapKey(next, c.fromB64(e.wrappedDek), sharedDekCtx(fromB.id, 2)))).toBe(
      c.toB64(fromB.dek),
    );
  });
});
