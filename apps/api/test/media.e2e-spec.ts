import { randomBytes, randomUUID } from 'node:crypto';

import { createUploadsResponseSchema, entrySchema, storageUsageSchema } from '@limy/contracts';

import { MediaService } from '../src/media/media.service.js';
import { StorageService } from '../src/media/storage.service.js';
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

/** Encrypt a "photo" + thumb exactly like the app: key derived from the entry DEK and photo id. */
async function sealPhoto(dek: Uint8Array, id: string, size = 50_000) {
  const c = await testCrypto();
  const plain = randomBytes(size);
  const key = c.deriveSubkey(dek, `photo:${id}`);
  return {
    plain,
    full: c.sealFile(key, plain, { type: 'photo', id, keyVersion: 1 }),
    thumb: c.sealFile(key, plain.subarray(0, 2_000), { type: 'thumb', id, keyVersion: 1 }),
  };
}

async function upload(w: Writer, dek: Uint8Array, count = 1, opts: { complete?: boolean } = {}) {
  const photos = await Promise.all(
    Array.from({ length: count }, async () => ({
      id: randomUUID(),
      ...(await sealPhoto(dek, randomUUID())),
    })),
  );
  // Re-seal with the real ids (ids must be known before sealing).
  for (const p of photos) Object.assign(p, await sealPhoto(dek, p.id));
  const res = createUploadsResponseSchema.parse(
    (
      await ctx
        .http()
        .post('/v1/media/uploads')
        .set(w.auth)
        .send({
          items: photos.map((p) => ({
            id: p.id,
            byteSize: p.full.length,
            thumbSize: p.thumb.length,
          })),
        })
        .expect(201)
    ).body,
  );
  for (const [i, target] of res.items.entries()) {
    const p = photos[i]!;
    expect((await fetch(target.putUrl, { method: 'PUT', body: Buffer.from(p.full) })).status).toBe(
      200,
    );
    expect(
      (await fetch(target.thumbPutUrl, { method: 'PUT', body: Buffer.from(p.thumb) })).status,
    ).toBe(200);
    if (opts.complete !== false)
      await ctx.http().post(`/v1/media/${p.id}/complete`).set(w.auth).expect(204);
  }
  return { photos, targets: res.items };
}

async function createEntry(w: Writer, dek: Uint8Array, mediaIds: string[]) {
  const c = await testCrypto();
  const id = randomUUID();
  const res = await ctx
    .http()
    .post('/v1/entries')
    .set(w.auth)
    .send({
      id,
      scope: 'PERSONAL',
      status: 'PUBLISHED',
      occurredOn: '2026-11-13',
      ciphertext: c.toB64(
        c.sealJson(dek, { v: 1, body: 'with photos' }, { type: 'entry', id, keyVersion: 1 }),
      ),
      wrappedDek: c.toB64(c.wrapKey(w.umk, dek, { type: 'entry-dek', id, keyVersion: 1 })),
      wrapKeyVersion: 1,
      mediaIds,
    });
  return res;
}

describe('encrypted photos', () => {
  it('uploads ciphertext directly to storage, attaches in order, and round-trips to the exact bytes', async () => {
    const w = await userWithKeys(ctx);
    const c = await testCrypto();
    const dek = c.randomKey();
    const { photos } = await upload(w, dek, 3);
    const order = [photos[2]!.id, photos[0]!.id, photos[1]!.id];
    const entry = entrySchema.parse(await createEntry(w, dek, order).then((r) => r.body));
    expect(entry.media.map((m) => m.id)).toEqual(order);

    // Download ciphertext via the signed URL and decrypt like the app.
    const m = entry.media[0]!;
    const blob = new Uint8Array(await (await fetch(m.url)).arrayBuffer());
    const key = c.deriveSubkey(dek, `photo:${m.id}`);
    const plain = c.openFile(key, blob, { type: 'photo', id: m.id, keyVersion: 1 });
    expect(Buffer.from(plain).equals(photos[2]!.plain)).toBe(true);
    // Storage holds ciphertext only.
    expect(Buffer.from(blob).includes(photos[2]!.plain.subarray(0, 64))).toBe(false);
    // A thumb can't be swapped in for the full image (different associated data).
    const thumb = new Uint8Array(await (await fetch(m.thumbUrl)).arrayBuffer());
    expect(() => c.openFile(key, thumb, { type: 'photo', id: m.id, keyVersion: 1 })).toThrow();
  });

  it('the store rejects an upload that differs from the declared size, and complete checks it landed', async () => {
    const w = await userWithKeys(ctx);
    const c = await testCrypto();
    const { photos, targets } = await upload(w, c.randomKey(), 1, { complete: false });
    // Overwrite attempt with a different size is refused by the signed Content-Length.
    expect(
      (
        await fetch(targets[0]!.putUrl, {
          method: 'PUT',
          body: Buffer.from(new Uint8Array(photos[0]!.full.length + 10)),
        })
      ).status,
    ).toBe(403);
    await ctx.http().post(`/v1/media/${photos[0]!.id}/complete`).set(w.auth).expect(204);

    const { photos: never } = await (async () => {
      const id = randomUUID();
      await ctx
        .http()
        .post('/v1/media/uploads')
        .set(w.auth)
        .send({ items: [{ id, byteSize: 1000, thumbSize: 100 }] })
        .expect(201);
      return { photos: [{ id }] };
    })();
    const res = await ctx.http().post(`/v1/media/${never[0]!.id}/complete`).set(w.auth).expect(409);
    expect(res.body.error.code).toBe('UPLOAD_INCOMPLETE');
  });

  it('only your own finished, unattached uploads can be attached', async () => {
    const owner = await userWithKeys(ctx);
    const other = await userWithKeys(ctx);
    const c = await testCrypto();
    const dek = c.randomKey();
    const mine = await upload(owner, dek, 1);
    const pending = await upload(owner, dek, 1, { complete: false });
    const theirs = await upload(other, c.randomKey(), 1);

    expect((await createEntry(owner, dek, [theirs.photos[0]!.id])).status).toBe(422);
    expect((await createEntry(owner, dek, [pending.photos[0]!.id])).status).toBe(422);
    expect((await createEntry(owner, dek, [mine.photos[0]!.id])).status).toBe(201);
    // Already attached to another entry.
    expect((await createEntry(owner, dek, [mine.photos[0]!.id])).status).toBe(422);
    // Strangers can't complete or see your uploads.
    await ctx.http().post(`/v1/media/${mine.photos[0]!.id}/complete`).set(other.auth).expect(404);
  });

  it('enforces the storage quota and reports usage', async () => {
    const w = await userWithKeys(ctx);
    const big = { id: randomUUID(), byteSize: 3 * 1024 * 1024, thumbSize: 1000 };
    const res = await ctx
      .http()
      .post('/v1/media/uploads')
      .set(w.auth)
      .send({ items: [big] })
      .expect(413);
    expect(res.body.error.code).toBe('QUOTA_EXCEEDED');
    await upload(w, (await testCrypto()).randomKey(), 2);
    const usage = storageUsageSchema.parse(
      (await ctx.http().get('/v1/me/storage').set(w.auth).expect(200)).body,
    );
    expect(usage.usedBytes).toBeGreaterThan(100_000);
    expect(usage.quotaBytes).toBe(3 * 1024 * 1024);
  });

  it('photos removed from an entry, abandoned uploads and purged entries leave no objects behind', async () => {
    const w = await userWithKeys(ctx);
    const c = await testCrypto();
    const dek = c.randomKey();
    const { photos } = await upload(w, dek, 2);
    const entry = entrySchema.parse(
      (
        await createEntry(
          w,
          dek,
          photos.map((p) => p.id),
        )
      ).body,
    );
    const storage = ctx.app.get(StorageService);
    const keysOf = async (id: string) => ctx.prisma.media.findUniqueOrThrow({ where: { id } });

    // Remove the second photo from the entry → detached → swept.
    const removed = await keysOf(photos[1]!.id);
    const updated = entrySchema.parse(
      (
        await ctx
          .http()
          .patch(`/v1/entries/${entry.id}`)
          .set(w.auth)
          .send({ revision: 1, mediaIds: [photos[0]!.id] })
          .expect(200)
      ).body,
    );
    expect(updated.media.map((m) => m.id)).toEqual([photos[0]!.id]);
    const media = ctx.app.get(MediaService);
    expect(await media.sweepOrphans()).toBeGreaterThanOrEqual(1);
    expect(await storage.size(removed.objectKey)).toBeNull();
    expect(await ctx.prisma.media.count({ where: { id: removed.id } })).toBe(0);

    // Abandoned (never attached) upload older than 24 h → swept.
    const { photos: abandoned } = await upload(w, dek, 1);
    const ab = await keysOf(abandoned[0]!.id);
    await ctx.prisma.media.update({
      where: { id: ab.id },
      data: { createdAt: new Date(Date.now() - 25 * 3600_000) },
    });
    await media.sweepOrphans();
    expect(await storage.size(ab.thumbKey)).toBeNull();

    // Purging the entry deletes its remaining photos immediately.
    const kept = await keysOf(photos[0]!.id);
    await ctx.http().delete(`/v1/entries/${entry.id}`).set(w.auth).expect(204);
    await ctx.http().post(`/v1/entries/${entry.id}/purge`).set(w.auth).expect(204);
    expect(await storage.size(kept.objectKey)).toBeNull();
    expect(await ctx.prisma.media.count({ where: { ownerId: w.userId } })).toBe(0);
  });
});
