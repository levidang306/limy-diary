import { randomUUID } from 'node:crypto';

import {
  coupleSpaceResponseSchema,
  inviteInfoSchema,
  type CoupleSpaceResponse,
} from '@limy/contracts';
import { createCoupleCrypto, type CoupleCrypto, type LimyCrypto } from '@limy/crypto';

import {
  createTestApp,
  FAST_KDF,
  resetDb,
  testCrypto,
  userWithKeys,
  type TestContext,
} from './helpers.js';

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

async function person(opts: { verified?: boolean } = {}): Promise<Person> {
  const p = await userWithKeys(ctx);
  if (opts.verified !== false) {
    await ctx
      .http()
      .post('/v1/auth/verify-email')
      .send({ token: ctx.outbox.tokenFor(p.email, /Confirm your email/) })
      .expect(204);
  }
  return p;
}

const current = async (p: Person): Promise<CoupleSpaceResponse> =>
  coupleSpaceResponseSchema.parse(
    (await ctx.http().get('/v1/couples/current').set(p.auth).expect(200)).body,
  );

/** Creator: new CSK and client-chosen space id; key wrap and profile are bound to it immediately. */
async function createSpace(p: Person) {
  const csk = c.randomKey();
  const id = randomUUID();
  const res = await ctx
    .http()
    .post('/v1/couples')
    .set(p.auth)
    .send({ id, wrappedCsk: c.toB64(cc.wrapCsk(p.umk, csk, id, p.userId, 1)) });
  return { res, csk, space: res.status === 201 ? coupleSpaceResponseSchema.parse(res.body) : null };
}

async function invite(p: Person, csk: Uint8Array, version = 1) {
  const inv = cc.createInvite(csk, version);
  const res = await ctx
    .http()
    .post('/v1/couples/current/invites')
    .set(p.auth)
    .send({
      lookupId: inv.lookupId,
      kdfSalt: c.toB64(inv.kdfSalt),
      wrappedCsk: c.toB64(inv.wrappedCsk),
      proof: c.toB64(inv.proof),
    });
  return { inv, res };
}

async function accept(p: Person, code: string) {
  const parsed = cc.parseInviteCode(code);
  const info = inviteInfoSchema.parse(
    (await ctx.http().get(`/v1/invites/${parsed.lookupId}`).set(p.auth).expect(200)).body,
  );
  const { csk, proof } = cc.openInvite(parsed, {
    kdfSalt: c.fromB64(info.kdfSalt),
    wrappedCsk: c.fromB64(info.wrappedCsk),
    cskVersion: info.cskVersion,
  });
  const res = await ctx
    .http()
    .post(`/v1/invites/${parsed.lookupId}/accept`)
    .set(p.auth)
    .send({
      proof: c.toB64(proof),
      wrappedCsk: c.toB64(cc.wrapCsk(p.umk, csk, info.spaceId, p.userId, info.cskVersion)),
    });
  return { res, csk, info };
}

async function pair() {
  const a = await person();
  const b = await person();
  const { csk, space } = await createSpace(a);
  const { inv } = await invite(a, csk);
  const { res } = await accept(b, inv.code);
  expect(res.status).toBe(200);
  return { a, b, csk, spaceId: space!.space.id };
}

describe('creating a couple space', () => {
  it('needs a confirmed email and diary keys', async () => {
    const unverified = await person({ verified: false });
    const { res } = await createSpace(unverified);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('EMAIL_NOT_VERIFIED');
  });

  it('one active space per person', async () => {
    const a = await person();
    expect((await createSpace(a)).res.status).toBe(201);
    const again = await createSpace(a);
    expect(again.res.status).toBe(409);
    expect(again.res.body.error.code).toBe('ALREADY_IN_COUPLE');
  });
});

describe('pairing with an invite code', () => {
  it('hands the couple key to the partner; both can open the shared profile', async () => {
    const a = await person();
    const b = await person();
    const { csk, space } = await createSpace(a);
    const spaceId = space!.space.id;
    const profile = cc.sealProfile(csk, spaceId, 1, { startDate: '2024-02-14', title: 'A & B' });
    await ctx
      .http()
      .patch('/v1/couples/current/profile')
      .set(a.auth)
      .send({ cskVersion: 1, profileCipher: c.toB64(profile) })
      .expect(200);

    const { inv, res } = await invite(a, csk);
    expect(res.status).toBe(201);
    expect((await current(a)).invite?.lookupId).toBe(inv.lookupId);
    // The server never receives the secret part of the code.
    const row = await ctx.prisma.coupleInvite.findFirstOrThrow({
      where: { lookupId: inv.lookupId, status: 'PENDING' },
    });
    expect(JSON.stringify(row)).not.toContain(inv.secret);

    const info = inviteInfoSchema.parse(
      (await ctx.http().get(`/v1/invites/${inv.lookupId}`).set(b.auth).expect(200)).body,
    );
    expect(info.inviterName).toBe('Test');
    const accepted = await accept(b, inv.code.toLowerCase());
    expect(accepted.res.status).toBe(200);

    const forA = await current(a);
    const forB = await current(b);
    expect(forA.members.map((m) => m.userId).sort()).toEqual([a.userId, b.userId].sort());
    expect(forA.invite).toBeNull();
    const bCsk = cc.unwrapCsk(b.umk, c.fromB64(forB.me.wrappedCsk!), spaceId, b.userId, 1);
    expect(c.toB64(bCsk)).toBe(c.toB64(csk));
    expect(cc.openProfile(bCsk, spaceId, 1, c.fromB64(forB.space.profileCipher!))).toEqual({
      startDate: '2024-02-14',
      title: 'A & B',
    });
    // The invite blob is gone once used.
    expect(
      (await ctx.prisma.coupleInvite.findFirstOrThrow({ where: { id: row.id } })).wrappedCsk,
    ).toBeNull();
  });

  it('a wrong code is refused; five wrong tries revoke the invite', async () => {
    const a = await person();
    const b = await person();
    const { csk } = await createSpace(a);
    const { inv } = await invite(a, csk);
    const wrongProof = c.toB64(c.randomKey());
    for (let i = 0; i < 5; i++) {
      const r = await ctx
        .http()
        .post(`/v1/invites/${inv.lookupId}/accept`)
        .set(b.auth)
        .send({
          proof: wrongProof,
          wrappedCsk: c.toB64(
            c.wrapKey(b.umk, c.randomKey(), { type: 'x', id: 'y', keyVersion: 1 }),
          ),
        });
      expect(r.body.error.code).toBe('INVALID_INVITE_CODE');
    }
    await ctx.http().get(`/v1/invites/${inv.lookupId}`).set(b.auth).expect(404);
    expect((await current(a)).members).toHaveLength(1);
  });

  it('declining needs the code too, and ends the invite', async () => {
    const a = await person();
    const b = await person();
    const { csk } = await createSpace(a);
    const { inv } = await invite(a, csk);
    await ctx
      .http()
      .post(`/v1/invites/${inv.lookupId}/decline`)
      .set(b.auth)
      .send({ proof: c.toB64(c.randomKey()) })
      .expect(403);
    await ctx
      .http()
      .post(`/v1/invites/${inv.lookupId}/decline`)
      .set(b.auth)
      .send({ proof: c.toB64(inv.proof) })
      .expect(204);
    await ctx.http().get(`/v1/invites/${inv.lookupId}`).set(b.auth).expect(404);
  });

  it('expired invites are refused', async () => {
    const a = await person();
    const b = await person();
    const { csk } = await createSpace(a);
    const { inv } = await invite(a, csk);
    await ctx.prisma.coupleInvite.updateMany({
      where: { lookupId: inv.lookupId, status: 'PENDING' },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    const r = await ctx.http().get(`/v1/invites/${inv.lookupId}`).set(b.auth).expect(410);
    expect(r.body.error.code).toBe('INVITE_EXPIRED');
  });

  it('you cannot accept your own invite, join while in another space, or join a full space', async () => {
    const { a, b, csk } = await pair();
    expect((await invite(a, csk)).res.body.error.code).toBe('COUPLE_FULL');

    const c1 = await person();
    const { csk: csk2 } = await createSpace(c1);
    const { inv } = await invite(c1, csk2);
    expect((await accept(c1, inv.code)).res.body.error.code).toBe('OWN_INVITE');
    expect((await accept(b, inv.code)).res.body.error.code).toBe('ALREADY_IN_COUPLE');
  });
});

describe('isolation', () => {
  it('someone outside a space can see or change nothing in it', async () => {
    const { a } = await pair();
    const stranger = await person();
    for (const [method, url, body] of [
      ['get', '/v1/couples/current', undefined],
      ['patch', '/v1/couples/current/profile', { cskVersion: 1, profileCipher: 'A'.repeat(80) }],
      [
        'post',
        '/v1/couples/current/invites',
        {
          lookupId: 'ABCD',
          kdfSalt: 'A'.repeat(22),
          wrappedCsk: 'A'.repeat(98),
          proof: 'A'.repeat(43),
        },
      ],
      ['post', '/v1/couples/current/leave', { confirm: 'LEAVE' }],
      [
        'post',
        '/v1/couples/current/reshare',
        { userId: a.userId, cskVersion: 1, sealedCsk: 'A'.repeat(120) },
      ],
    ] as const) {
      const req = ctx.http()[method](url).set(stranger.auth);
      const r = body ? await req.send(body) : await req;
      expect(r.status, `${method} ${url}`).toBe(404);
      expect(r.body.error.code).toBe('NO_COUPLE');
    }
    await ctx.http().get('/v1/couples/current').expect(401);
  });
});

describe('leaving and renewing the key', () => {
  it('the leaver loses access at once; the other must renew the key before inviting again', async () => {
    const { a, b, csk, spaceId } = await pair();
    await ctx
      .http()
      .post('/v1/couples/current/leave')
      .set(b.auth)
      .send({ confirm: 'nope' })
      .expect(422);
    await ctx
      .http()
      .post('/v1/couples/current/leave')
      .set(b.auth)
      .send({ confirm: 'LEAVE' })
      .expect(204);
    await ctx.http().get('/v1/couples/current').set(b.auth).expect(404);

    const after = await current(a);
    expect(after.members.map((m) => m.userId)).toEqual([a.userId]);
    expect(after.space.needsKeyRotation).toBe(true);
    expect((await invite(a, csk)).res.body.error.code).toBe('KEY_ROTATION_REQUIRED');

    const csk2 = c.randomKey();
    const rotated = coupleSpaceResponseSchema.parse(
      (
        await ctx
          .http()
          .post('/v1/couples/current/rotate-key')
          .set(a.auth)
          .send({
            fromVersion: 1,
            wrappedCsk: c.toB64(cc.wrapCsk(a.umk, csk2, spaceId, a.userId, 2)),
          })
          .expect(200)
      ).body,
    );
    expect(rotated.space).toMatchObject({ cskVersion: 2, needsKeyRotation: false });
    expect((await invite(a, csk2, 2)).res.status).toBe(201);
    // The leaver can start fresh elsewhere.
    expect((await createSpace(b)).res.status).toBe(201);
  });

  it('the key can only be renewed while alone', async () => {
    const { a, spaceId } = await pair();
    const r = await ctx
      .http()
      .post('/v1/couples/current/rotate-key')
      .set(a.auth)
      .send({
        fromVersion: 1,
        wrappedCsk: c.toB64(cc.wrapCsk(a.umk, c.randomKey(), spaceId, a.userId, 2)),
      })
      .expect(409);
    expect(r.body.error.code).toBe('PARTNER_PRESENT');
  });
});

describe('partner-assisted recovery after a diary reset', () => {
  it('the partner re-shares the couple key to the new identity key', async () => {
    const { a, b, csk, spaceId } = await pair();
    // B loses both secrets and starts a new diary.
    await ctx.http().delete('/v1/keys').set(b.auth).send({ confirm: 'RESET MY DIARY' }).expect(204);
    expect((await current(a)).members.find((m) => m.userId === b.userId)?.keyStatus).toBe(
      'NEEDS_RESHARE',
    );

    const { umk: newUmk, upload } = c.setupUserKeys(b.userId, 'a brand new diary phrase', FAST_KDF);
    await ctx
      .http()
      .put('/v1/keys')
      .set(b.auth)
      .send({
        suite: 1,
        umkVersion: 1,
        kdf: {
          salt: c.toB64(upload.kdf.salt),
          opsLimit: upload.kdf.opsLimit,
          memLimit: upload.kdf.memLimit,
        },
        umkWrappedByPass: c.toB64(upload.umkWrappedByPass),
        umkWrappedByRecovery: c.toB64(upload.umkWrappedByRecovery),
        publicKey: c.toB64(upload.publicKey),
        privateKeyWrapped: c.toB64(upload.privateKeyWrapped),
        umkVerifier: c.toB64(upload.umkVerifier),
      })
      .expect(200);

    // A sees B's new public key and seals the CSK to it.
    const view = await current(a);
    const bMember = view.members.find((m) => m.userId === b.userId)!;
    expect(c.toB64(c.fromB64(bMember.publicKey!))).toBe(c.toB64(upload.publicKey));
    const sealed = cc.sealCskTo(c.fromB64(bMember.publicKey!), csk, spaceId, 1);
    await ctx
      .http()
      .post('/v1/couples/current/reshare')
      .set(a.auth)
      .send({ userId: b.userId, cskVersion: 1, sealedCsk: c.toB64(sealed) })
      .expect(204);

    // B opens it with the new identity key and stores a normal UMK-wrapped copy.
    const forB = await current(b);
    const sk = c.openIdentityKey(b.userId, newUmk, upload.privateKeyWrapped, 1);
    const recovered = cc.openResharedCsk(c.fromB64(forB.me.sealedCsk!), upload.publicKey, sk, {
      spaceId,
      version: 1,
    });
    expect(c.toB64(recovered)).toBe(c.toB64(csk));
    await ctx
      .http()
      .put('/v1/couples/current/my-key')
      .set(b.auth)
      .send({
        cskVersion: 1,
        wrappedCsk: c.toB64(cc.wrapCsk(newUmk, recovered, spaceId, b.userId, 1)),
      })
      .expect(200);
    expect((await current(a)).members.every((m) => m.keyStatus === 'OK')).toBe(true);
    // Nothing to re-share any more.
    await ctx
      .http()
      .post('/v1/couples/current/reshare')
      .set(a.auth)
      .send({ userId: b.userId, cskVersion: 1, sealedCsk: c.toB64(sealed) })
      .expect(409);
  });
});
