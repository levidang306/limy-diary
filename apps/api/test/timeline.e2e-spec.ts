import { randomBytes, randomUUID } from 'node:crypto';

import {
  createUploadsResponseSchema,
  timelineSummaryResponseSchema,
  type TimelineBucket,
} from '@limy/contracts';
import type { LimyCrypto } from '@limy/crypto';

import {
  createTestApp,
  pairCouple,
  resetDb,
  testCrypto,
  userWithKeys,
  type TestContext,
} from './helpers.js';

let ctx: TestContext;
let c: LimyCrypto;

beforeAll(async () => {
  ctx = await createTestApp();
  await resetDb(ctx.prisma);
  c = await testCrypto();
});
afterAll(async () => {
  await ctx.app.close();
});

type Writer = { auth: Record<string, string>; umk: Uint8Array };

/** Uploads opaque photo blobs (the server never looks inside) and returns their ids. */
async function photos(w: Writer, count: number): Promise<string[]> {
  if (count === 0) return [];
  const items = Array.from({ length: count }, () => ({
    id: randomUUID(),
    full: randomBytes(2000),
    thumb: randomBytes(500),
  }));
  const res = createUploadsResponseSchema.parse(
    (
      await ctx
        .http()
        .post('/v1/media/uploads')
        .set(w.auth)
        .send({
          items: items.map((p) => ({
            id: p.id,
            byteSize: p.full.length,
            thumbSize: p.thumb.length,
          })),
        })
        .expect(201)
    ).body,
  );
  for (const [i, t] of res.items.entries()) {
    await fetch(t.putUrl, { method: 'PUT', body: items[i]!.full });
    await fetch(t.thumbPutUrl, { method: 'PUT', body: items[i]!.thumb });
    await ctx.http().post(`/v1/media/${t.id}/complete`).set(w.auth).expect(204);
  }
  return items.map((p) => p.id);
}

async function entry(
  w: Writer,
  occurredOn: string,
  opts: {
    photos?: number;
    status?: 'DRAFT' | 'PUBLISHED';
    shared?: { spaceId: string; csk: Uint8Array };
  } = {},
): Promise<string> {
  const id = randomUUID();
  const dek = c.randomKey();
  const mediaIds = await photos(w, opts.photos ?? 0);
  await ctx
    .http()
    .post('/v1/entries')
    .set(w.auth)
    .send({
      id,
      status: opts.status ?? 'PUBLISHED',
      occurredOn,
      ciphertext: c.toB64(
        c.sealJson(dek, { v: 1, body: 'x' }, { type: 'entry', id, keyVersion: 1 }),
      ),
      mediaIds,
      ...(opts.shared
        ? {
            scope: 'SHARED',
            coupleSpaceId: opts.shared.spaceId,
            wrappedDek: c.toB64(
              c.wrapKey(opts.shared.csk, dek, { type: 'entry-dek-shared', id, keyVersion: 1 }),
            ),
          }
        : {
            scope: 'PERSONAL',
            wrappedDek: c.toB64(c.wrapKey(w.umk, dek, { type: 'entry-dek', id, keyVersion: 1 })),
          }),
      wrapKeyVersion: 1,
    })
    .expect(201);
  return id;
}

async function summary(w: Writer, q: string) {
  return timelineSummaryResponseSchema.parse(
    (await ctx.http().get(`/v1/timeline/summary?${q}`).set(w.auth).expect(200)).body,
  ).buckets;
}

const shape = (b: TimelineBucket) => ({
  period: b.period,
  entryCount: b.entryCount,
  photoCount: b.photoCount,
  firstDay: b.firstDay,
  lastDay: b.lastDay,
  covers: b.covers.map((e) => e.id),
});

describe('timeline summary', () => {
  it('buckets published entries by month and year, newest first', async () => {
    const w = await userWithKeys(ctx);
    const novPhotos = await entry(w, '2026-11-03', { photos: 2 });
    await entry(w, '2026-11-20');
    const oct = await entry(w, '2026-10-05', { photos: 1 });
    await entry(w, '2025-06-01');
    // Never counted: drafts and Recently deleted.
    await entry(w, '2026-11-21', { status: 'DRAFT', photos: 1 });
    const gone = await entry(w, '2026-10-06', { photos: 1 });
    await ctx.http().delete(`/v1/entries/${gone}`).set(w.auth).expect(204);

    expect((await summary(w, 'granularity=month')).map(shape)).toEqual([
      {
        period: '2026-11',
        entryCount: 2,
        photoCount: 2,
        firstDay: '2026-11-03',
        lastDay: '2026-11-20',
        covers: [novPhotos],
      },
      {
        period: '2026-10',
        entryCount: 1,
        photoCount: 1,
        firstDay: '2026-10-05',
        lastDay: '2026-10-05',
        covers: [oct],
      },
      {
        period: '2025-06',
        entryCount: 1,
        photoCount: 0,
        firstDay: '2025-06-01',
        lastDay: '2025-06-01',
        covers: [],
      },
    ]);
    const years = await summary(w, 'granularity=year');
    expect(years.map((b) => [b.period, b.entryCount, b.photoCount])).toEqual([
      ['2026', 3, 3],
      ['2025', 1, 0],
    ]);
    // Covers are full entries with signed URLs to photo ciphertext, ready for the collage.
    expect(years[0]!.covers[0]!.media.map((m) => m.thumbUrl)).toHaveLength(2);
  });

  it('caps covers at 4 entries per period, latest first', async () => {
    const w = await userWithKeys(ctx);
    const ids = [];
    for (const day of ['2026-03-01', '2026-03-02', '2026-03-03', '2026-03-04', '2026-03-05']) {
      ids.push(await entry(w, day, { photos: 1 }));
    }
    const [march] = await summary(w, 'granularity=month');
    expect(march!.photoCount).toBe(5);
    expect(march!.covers.map((e) => e.id)).toEqual(ids.slice(1).reverse());
  });

  it('respects Mine / Ours / All and never leaks a partner’s personal entries', async () => {
    const { a, b, spaceId, csk } = await pairCouple(ctx);
    await entry(a, '2026-11-01', { photos: 1 }); // A's personal
    const ours = await entry(b, '2026-11-02', { photos: 1, shared: { spaceId, csk } });
    await entry(b, '2026-09-09', { photos: 3 }); // B's personal

    const count = async (w: Writer, scope: string) =>
      (await summary(w, `scope=${scope}`)).map((x) => [x.period, x.entryCount, x.photoCount]);
    expect(await count(a, 'PERSONAL')).toEqual([['2026-11', 1, 1]]);
    expect(await count(a, 'SHARED')).toEqual([['2026-11', 1, 1]]);
    expect(await count(a, 'ALL')).toEqual([['2026-11', 2, 2]]); // not B's September
    expect(await count(b, 'ALL')).toEqual([
      ['2026-11', 1, 1],
      ['2026-09', 1, 3],
    ]);
    const shared = await summary(a, 'scope=SHARED');
    expect(shared[0]!.covers.map((e) => e.id)).toEqual([ours]);

    const stranger = await userWithKeys(ctx);
    expect(await summary(stranger, 'scope=ALL')).toEqual([]);
    await ctx.http().get('/v1/timeline/summary?granularity=week').set(a.auth).expect(422);
    await ctx.http().get('/v1/timeline/summary').expect(401);
  });
});
