import { keysResponseSchema, userSchema } from '@limy/contracts';
import { createLimyCrypto, type LimyCrypto } from '@limy/crypto';
import sodium from 'libsodium-wrappers-sumo';

import { createTestApp, resetDb, signup, type TestContext } from './helpers.js';

const FAST = { opsLimit: 1, memLimit: 8 * 1024 * 1024 };
const PASSPHRASE = 'violet harbour lantern morning';

let ctx: TestContext;
let c: LimyCrypto;

beforeAll(async () => {
  await sodium.ready;
  c = createLimyCrypto(sodium);
  ctx = await createTestApp();
  await resetDb(ctx.prisma);
});

afterAll(async () => {
  await ctx.app.close();
});

const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

async function userWithToken() {
  const s = await signup(ctx);
  const me = userSchema.parse(
    (await ctx.http().get('/v1/me').set(bearer(s.accessToken)).expect(200)).body,
  );
  return { ...s, userId: me.id, me };
}

function setupBody(userId: string) {
  const setup = c.setupUserKeys(userId, PASSPHRASE, FAST);
  const u = setup.upload;
  return {
    setup,
    body: {
      suite: u.suite,
      umkVersion: u.umkVersion,
      kdf: { salt: c.toB64(u.kdf.salt), opsLimit: u.kdf.opsLimit, memLimit: u.kdf.memLimit },
      umkWrappedByPass: c.toB64(u.umkWrappedByPass),
      umkWrappedByRecovery: c.toB64(u.umkWrappedByRecovery),
      publicKey: c.toB64(u.publicKey),
      privateKeyWrapped: c.toB64(u.privateKeyWrapped),
      umkVerifier: c.toB64(u.umkVerifier),
    },
  };
}

describe('diary keys', () => {
  it('requires authentication', async () => {
    await ctx.http().get('/v1/keys').expect(401);
    await ctx.http().put('/v1/keys').send({}).expect(401);
  });

  it('stores blobs once, returns them byte-for-byte, and a new device can unlock with passphrase or recovery code', async () => {
    const { accessToken, userId, me } = await userWithToken();
    expect(me.keysInitialized).toBe(false);
    expect(
      (await ctx.http().get('/v1/keys').set(bearer(accessToken)).expect(404)).body.error.code,
    ).toBe('KEYS_NOT_SET');

    const { setup, body } = setupBody(userId);
    await ctx.http().put('/v1/keys').set(bearer(accessToken)).send(body).expect(200);
    const after = userSchema.parse((await ctx.http().get('/v1/me').set(bearer(accessToken))).body);
    expect(after.keysInitialized).toBe(true);

    // "New device": download and unlock.
    const keys = keysResponseSchema.parse(
      (await ctx.http().get('/v1/keys').set(bearer(accessToken)).expect(200)).body,
    );
    expect(keys.umkWrappedByPass).toBe(body.umkWrappedByPass);
    const kdf = {
      salt: c.fromB64(keys.kdf.salt),
      opsLimit: keys.kdf.opsLimit,
      memLimit: keys.kdf.memLimit,
    };
    const viaPass = c.unlockWithPassphrase(
      userId,
      PASSPHRASE,
      kdf,
      c.fromB64(keys.umkWrappedByPass),
      keys.umkVersion,
    );
    const viaCode = c.unlockWithRecoveryCode(
      userId,
      setup.recoveryCode,
      c.fromB64(keys.umkWrappedByRecovery),
      1,
    );
    expect(c.toB64(viaPass)).toBe(c.toB64(setup.umk));
    expect(c.toB64(viaCode)).toBe(c.toB64(setup.umk));
    c.openIdentityKey(userId, viaPass, c.fromB64(keys.privateKeyWrapped), 1);
  });

  it('never overwrites existing keys', async () => {
    const { accessToken, userId } = await userWithToken();
    await ctx
      .http()
      .put('/v1/keys')
      .set(bearer(accessToken))
      .send(setupBody(userId).body)
      .expect(200);
    const res = await ctx
      .http()
      .put('/v1/keys')
      .set(bearer(accessToken))
      .send(setupBody(userId).body)
      .expect(409);
    expect(res.body.error.code).toBe('KEYS_EXIST');
  });

  it('validates blob shapes', async () => {
    const { accessToken, userId } = await userWithToken();
    const { body } = setupBody(userId);
    await ctx
      .http()
      .put('/v1/keys')
      .set(bearer(accessToken))
      .send({ ...body, umkWrappedByPass: 'tooshort' })
      .expect(422);
    await ctx
      .http()
      .put('/v1/keys')
      .set(bearer(accessToken))
      .send({ ...body, kdf: { ...body.kdf, memLimit: 1024 } })
      .expect(422);
  });

  it('changing the passphrase requires proof of the UMK', async () => {
    const { accessToken, userId } = await userWithToken();
    const { setup, body } = setupBody(userId);
    await ctx.http().put('/v1/keys').set(bearer(accessToken)).send(body).expect(200);

    const changed = c.rewrapWithPassphrase(userId, setup.umk, 'a brand new diary phrase', 1, FAST);
    const change = {
      kdf: {
        salt: c.toB64(changed.kdf.salt),
        opsLimit: changed.kdf.opsLimit,
        memLimit: changed.kdf.memLimit,
      },
      umkWrappedByPass: c.toB64(changed.umkWrappedByPass),
    };
    // A stolen session without the UMK can't produce the verifier.
    const forged = await ctx
      .http()
      .patch('/v1/keys/passphrase')
      .set(bearer(accessToken))
      .send({ ...change, umkVerifier: c.toB64(c.umkVerifier(c.randomKey())) })
      .expect(403);
    expect(forged.body.error.code).toBe('INVALID_KEY_PROOF');

    await ctx
      .http()
      .patch('/v1/keys/passphrase')
      .set(bearer(accessToken))
      .send({ ...change, umkVerifier: body.umkVerifier })
      .expect(200);
    const keys = keysResponseSchema.parse(
      (await ctx.http().get('/v1/keys').set(bearer(accessToken))).body,
    );
    const kdf = {
      salt: c.fromB64(keys.kdf.salt),
      opsLimit: keys.kdf.opsLimit,
      memLimit: keys.kdf.memLimit,
    };
    const umk = c.unlockWithPassphrase(
      userId,
      'a brand new diary phrase',
      kdf,
      c.fromB64(keys.umkWrappedByPass),
      1,
    );
    expect(c.toB64(umk)).toBe(c.toB64(setup.umk));
  });

  it('regenerating the recovery code requires proof too', async () => {
    const { accessToken, userId } = await userWithToken();
    const { setup, body } = setupBody(userId);
    await ctx.http().put('/v1/keys').set(bearer(accessToken)).send(body).expect(200);
    const fresh = c.rewrapWithNewRecoveryCode(userId, setup.umk, 1);
    await ctx
      .http()
      .patch('/v1/keys/recovery')
      .set(bearer(accessToken))
      .send({
        umkVerifier: c.toB64(c.umkVerifier(c.randomKey())),
        umkWrappedByRecovery: c.toB64(fresh.umkWrappedByRecovery),
      })
      .expect(403);
    await ctx
      .http()
      .patch('/v1/keys/recovery')
      .set(bearer(accessToken))
      .send({
        umkVerifier: body.umkVerifier,
        umkWrappedByRecovery: c.toB64(fresh.umkWrappedByRecovery),
      })
      .expect(200);
  });

  it('keys are strictly per user', async () => {
    const a = await userWithToken();
    const b = await userWithToken();
    const { body } = setupBody(a.userId);
    await ctx.http().put('/v1/keys').set(bearer(a.accessToken)).send(body).expect(200);
    await ctx.http().get('/v1/keys').set(bearer(b.accessToken)).expect(404);
    // B can't use A's verifier against B's (non-existent) keys, nor touch A's.
    await ctx
      .http()
      .patch('/v1/keys/passphrase')
      .set(bearer(b.accessToken))
      .send({
        umkVerifier: body.umkVerifier,
        kdf: body.kdf,
        umkWrappedByPass: body.umkWrappedByPass,
      })
      .expect(404);
  });

  it('reset needs the exact confirmation and a recent sign-in', async () => {
    const { accessToken, userId } = await userWithToken();
    await ctx
      .http()
      .put('/v1/keys')
      .set(bearer(accessToken))
      .send(setupBody(userId).body)
      .expect(200);
    await ctx
      .http()
      .delete('/v1/keys')
      .set(bearer(accessToken))
      .send({ confirm: 'yes' })
      .expect(422);

    await ctx.prisma.session.updateMany({
      where: { userId },
      data: { createdAt: new Date(Date.now() - 11 * 60_000) },
    });
    const stale = await ctx
      .http()
      .delete('/v1/keys')
      .set(bearer(accessToken))
      .send({ confirm: 'RESET MY DIARY' })
      .expect(403);
    expect(stale.body.error.code).toBe('REAUTH_REQUIRED');

    await ctx.prisma.session.updateMany({ where: { userId }, data: { createdAt: new Date() } });
    await ctx
      .http()
      .delete('/v1/keys')
      .set(bearer(accessToken))
      .send({ confirm: 'RESET MY DIARY' })
      .expect(204);
    await ctx.http().get('/v1/keys').set(bearer(accessToken)).expect(404);
  });
});
