import {
  TIMELINE_COVERS_PER_BUCKET,
  TRASH_RETENTION_DAYS,
  type CreateEntryRequest,
  type Entry as EntryDto,
  type EntryDaysResponse,
  type EntryListResponse,
  type EntryMedia,
  type ShareEntryRequest,
  type TimelineBucket,
  type TimelineSummaryResponse,
  type UnshareEntryRequest,
  type UpdateEntryRequest,
} from '@limy/contracts';
import { Injectable } from '@nestjs/common';

import { Errors } from '../common/errors.js';
import type { Entry, Prisma } from '../generated/prisma/client.js';
import { MediaService } from '../media/media.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

const bytes = (b64: string) => Buffer.from(b64, 'base64url');
const b64 = (buf: Uint8Array) => Buffer.from(buf).toString('base64url');
const toDate = (day: string) => new Date(`${day}T00:00:00.000Z`);
const toDay = (d: Date) => d.toISOString().slice(0, 10);

type ListScope = 'PERSONAL' | 'SHARED' | 'ALL';

export function toEntryDto(
  e: Entry,
  extras: {
    media?: EntryMedia[];
    reactions?: { userId: string; kind: string }[];
    commentCount?: number;
  } = {},
): EntryDto {
  return {
    id: e.id,
    authorId: e.authorId,
    scope: e.scope,
    coupleSpaceId: e.coupleSpaceId,
    status: e.status,
    occurredOn: toDay(e.occurredOn),
    ciphertext: b64(e.ciphertext),
    wrappedDek: b64(e.wrappedDek),
    wrapKeyVersion: e.wrapKeyVersion,
    revision: e.revision,
    createdAt: e.createdAt.toISOString(),
    updatedAt: e.updatedAt.toISOString(),
    deletedAt: e.deletedAt?.toISOString() ?? null,
    media: extras.media ?? [],
    reactions: extras.reactions ?? [],
    commentCount: extras.commentCount ?? 0,
  };
}

interface Cursor {
  o: string; // occurredOn
  i: string; // id
}
const encodeCursor = (c: Cursor) => Buffer.from(JSON.stringify(c)).toString('base64url');
function decodeCursor(raw: string): Cursor | null {
  try {
    const c = JSON.parse(Buffer.from(raw, 'base64url').toString()) as Cursor;
    return /^\d{4}-\d{2}-\d{2}$/.test(c.o) && typeof c.i === 'string' ? c : null;
  } catch {
    return null;
  }
}

/**
 * Diary entries — the single place that decides who may touch an entry (SECURITY.md §3):
 * - read:  your own personal entries, and shared entries of the couple space you are *currently* in;
 *          drafts and Recently deleted are author-only even when shared.
 * - write: the author only — and for shared entries only while still a member of that space.
 * Every rule is in the SQL WHERE clause; nothing is fetched and filtered afterwards.
 */
@Injectable()
export class EntriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly media: MediaService,
    private readonly notifications: NotificationsService,
  ) {}

  // ---- access ------------------------------------------------------------------------

  /** The caller's active couple space, if any. */
  private async activeSpace(actorId: string) {
    const m = await this.prisma.coupleMember.findFirst({
      where: { userId: actorId, leftAt: null, coupleSpace: { status: 'ACTIVE' } },
      select: { coupleSpace: { select: { id: true, cskVersion: true } } },
    });
    return m?.coupleSpace ?? null;
  }

  private scopeWhere(
    actorId: string,
    spaceId: string | null,
    scope: ListScope,
  ): Prisma.EntryWhereInput {
    const personal: Prisma.EntryWhereInput = { authorId: actorId, scope: 'PERSONAL' };
    const shared: Prisma.EntryWhereInput | null = spaceId
      ? { scope: 'SHARED', coupleSpaceId: spaceId }
      : null;
    if (scope === 'PERSONAL') return personal;
    if (scope === 'SHARED') return shared ?? { id: { in: [] } };
    return shared ? { OR: [personal, shared] } : personal;
  }

  /** Entries the caller may read (drafts/deleted only their own). */
  private async readableWhere(actorId: string, id?: string): Promise<Prisma.EntryWhereInput> {
    const space = await this.activeSpace(actorId);
    return {
      ...(id ? { id } : {}),
      AND: [
        this.scopeWhere(actorId, space?.id ?? null, 'ALL'),
        { OR: [{ authorId: actorId }, { status: 'PUBLISHED', deletedAt: null }] },
      ],
    };
  }

  /** Entries the caller may change: their own, and shared ones only within their current space. */
  private async writableWhere(actorId: string, id: string): Promise<Prisma.EntryWhereInput> {
    const space = await this.activeSpace(actorId);
    return {
      id,
      authorId: actorId,
      OR: [
        { scope: 'PERSONAL' },
        ...(space ? [{ scope: 'SHARED' as const, coupleSpaceId: space.id }] : []),
      ],
    };
  }

  private async withExtras(entries: Entry[]): Promise<EntryDto[]> {
    const ids = entries.map((e) => e.id);
    const sharedIds = entries.filter((e) => e.scope === 'SHARED').map((e) => e.id);
    const [media, reactions, counts] = await Promise.all([
      this.media.forEntries(ids),
      sharedIds.length
        ? this.prisma.reaction.findMany({
            where: { entryId: { in: sharedIds } },
            orderBy: { createdAt: 'asc' },
          })
        : Promise.resolve([]),
      sharedIds.length
        ? this.prisma.comment.groupBy({
            by: ['entryId'],
            where: { entryId: { in: sharedIds }, deletedAt: null },
            _count: { _all: true },
          })
        : Promise.resolve([]),
    ]);
    return entries.map((e) =>
      toEntryDto(e, {
        media: media.get(e.id) ?? [],
        reactions: reactions
          .filter((r) => r.entryId === e.id)
          .map((r) => ({ userId: r.userId, kind: r.kind })),
        commentCount: counts.find((c) => c.entryId === e.id)?._count._all ?? 0,
      }),
    );
  }

  // ---- reads ---------------------------------------------------------------------------

  async list(
    actorId: string,
    q: {
      scope: ListScope;
      status: 'DRAFT' | 'PUBLISHED';
      deleted: boolean;
      from?: string;
      to?: string;
      cursor?: string;
      limit: number;
    },
  ): Promise<EntryListResponse> {
    const space = await this.activeSpace(actorId);
    const cursor = q.cursor ? decodeCursor(q.cursor) : null;
    const where: Prisma.EntryWhereInput = {
      AND: [
        this.scopeWhere(actorId, space?.id ?? null, q.scope),
        // Drafts and Recently deleted are only ever your own.
        q.deleted
          ? { authorId: actorId, deletedAt: { not: null } }
          : { deletedAt: null, status: q.status },
        q.status === 'DRAFT' ? { authorId: actorId } : {},
        q.from || q.to
          ? {
              occurredOn: {
                ...(q.from ? { gte: toDate(q.from) } : {}),
                ...(q.to ? { lte: toDate(q.to) } : {}),
              },
            }
          : {},
        cursor
          ? {
              OR: [
                { occurredOn: { lt: toDate(cursor.o) } },
                { occurredOn: toDate(cursor.o), id: { lt: cursor.i } },
              ],
            }
          : {},
      ],
    };
    const rows = await this.prisma.entry.findMany({
      where,
      orderBy: [{ occurredOn: 'desc' }, { id: 'desc' }],
      take: q.limit + 1,
    });
    const page = rows.slice(0, q.limit);
    const last = page.at(-1);
    return {
      items: await this.withExtras(page),
      nextCursor:
        rows.length > q.limit && last
          ? encodeCursor({ o: toDay(last.occurredOn), i: last.id })
          : null,
    };
  }

  /** Days in a range that have published entries — for calendar dots. No ciphertext. */
  async days(
    actorId: string,
    from: string,
    to: string,
    scope: ListScope = 'PERSONAL',
  ): Promise<EntryDaysResponse> {
    const space = await this.activeSpace(actorId);
    const groups = await this.prisma.entry.groupBy({
      by: ['occurredOn'],
      where: {
        AND: [
          this.scopeWhere(actorId, space?.id ?? null, scope),
          {
            status: 'PUBLISHED',
            deletedAt: null,
            occurredOn: { gte: toDate(from), lte: toDate(to) },
          },
        ],
      },
      _count: { _all: true },
      orderBy: { occurredOn: 'asc' },
    });
    return { days: groups.map((g) => ({ date: toDay(g.occurredOn), count: g._count._all })) };
  }

  /**
   * Month/year buckets for the timeline: counts plus a few cover entries with photos.
   * Aggregation runs over the same access rules as `list` (published, not deleted, in scope).
   */
  async timelineSummary(
    actorId: string,
    scope: ListScope,
    granularity: 'month' | 'year',
  ): Promise<TimelineSummaryResponse> {
    const space = await this.activeSpace(actorId);
    const visible: Prisma.EntryWhereInput = {
      AND: [
        this.scopeWhere(actorId, space?.id ?? null, scope),
        { status: 'PUBLISHED', deletedAt: null },
      ],
    };
    const period = (d: Date) => toDay(d).slice(0, granularity === 'year' ? 4 : 7);
    const [days, photos] = await Promise.all([
      this.prisma.entry.groupBy({
        by: ['occurredOn'],
        where: visible,
        _count: { _all: true },
        orderBy: { occurredOn: 'desc' },
      }),
      this.prisma.media.findMany({
        where: { status: 'READY', entry: visible },
        select: { entryId: true, entry: { select: { occurredOn: true } } },
        orderBy: [{ entry: { occurredOn: 'desc' } }, { entryId: 'desc' }, { position: 'asc' }],
      }),
    ]);

    type Acc = Omit<TimelineBucket, 'covers'> & { coverIds: string[] };
    const buckets = new Map<string, Acc>();
    for (const d of days) {
      const key = period(d.occurredOn);
      const day = toDay(d.occurredOn);
      const b = buckets.get(key) ?? {
        period: key,
        entryCount: 0,
        photoCount: 0,
        firstDay: day,
        lastDay: day,
        coverIds: [],
      };
      b.entryCount += d._count._all;
      if (day < b.firstDay) b.firstDay = day;
      if (day > b.lastDay) b.lastDay = day;
      buckets.set(key, b);
    }
    for (const m of photos) {
      const b = buckets.get(period(m.entry!.occurredOn));
      if (!b) continue;
      b.photoCount += 1;
      if (b.coverIds.length < TIMELINE_COVERS_PER_BUCKET && !b.coverIds.includes(m.entryId!)) {
        b.coverIds.push(m.entryId!);
      }
    }

    const coverIds = [...buckets.values()].flatMap((b) => b.coverIds);
    const covers = coverIds.length
      ? await this.withExtras(
          await this.prisma.entry.findMany({ where: { AND: [visible, { id: { in: coverIds } }] } }),
        )
      : [];
    const byId = new Map(covers.map((e) => [e.id, e]));
    return {
      buckets: [...buckets.values()].map(({ coverIds: ids, ...b }) => ({
        ...b,
        covers: ids.map((id) => byId.get(id)).filter((e): e is EntryDto => !!e),
      })),
    };
  }

  async get(actorId: string, id: string): Promise<EntryDto> {
    const entry = await this.prisma.entry.findFirst({
      where: await this.readableWhere(actorId, id),
    });
    if (!entry) throw Errors.notFound('Entry');
    return (await this.withExtras([entry]))[0]!;
  }

  /** For reactions/comments: a published, non-deleted shared entry the caller can read. */
  async requireSharedReadable(actorId: string, id: string): Promise<Entry> {
    const space = await this.activeSpace(actorId);
    const entry = space
      ? await this.prisma.entry.findFirst({
          where: {
            id,
            scope: 'SHARED',
            coupleSpaceId: space.id,
            status: 'PUBLISHED',
            deletedAt: null,
          },
        })
      : null;
    if (!entry) throw Errors.notFound('Entry');
    return entry;
  }

  // ---- writes ----------------------------------------------------------------------------

  async create(actorId: string, body: CreateEntryRequest): Promise<EntryDto> {
    const keys = await this.prisma.userKeys.findUnique({
      where: { userId: actorId },
      select: { umkVersion: true },
    });
    if (!keys) throw Errors.keysNotSet();
    if (body.scope === 'SHARED') {
      const space = await this.activeSpace(actorId);
      if (!space || space.id !== body.coupleSpaceId) throw Errors.noCouple();
      if (body.wrapKeyVersion !== space.cskVersion) throw Errors.staleKeyVersion();
    }

    const existing = await this.prisma.entry.findUnique({ where: { id: body.id } });
    if (existing) {
      // Idempotent retry of the same upload (e.g. the response was lost on a flaky connection).
      if (existing.authorId === actorId && b64(existing.ciphertext) === body.ciphertext)
        return this.get(actorId, existing.id);
      throw Errors.entryExists();
    }
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.entry.create({
          data: {
            id: body.id,
            authorId: actorId,
            scope: body.scope,
            coupleSpaceId: body.scope === 'SHARED' ? body.coupleSpaceId! : null,
            status: body.status,
            occurredOn: toDate(body.occurredOn),
            ciphertext: bytes(body.ciphertext),
            wrappedDek: bytes(body.wrappedDek),
            wrapKeyVersion: body.wrapKeyVersion,
          },
        });
        await this.media.attach(tx, actorId, body.id, body.mediaIds);
      });
    } catch (err) {
      if ((err as { code?: string }).code === 'P2002') throw Errors.entryExists();
      throw err;
    }
    if (body.scope === 'SHARED' && body.status === 'PUBLISHED')
      await this.notifications.sharedMemory(actorId, body.id);
    return this.get(actorId, body.id);
  }

  async update(actorId: string, id: string, body: UpdateEntryRequest): Promise<EntryDto> {
    const where = await this.writableWhere(actorId, id);
    const before = await this.prisma.entry.findFirst({
      where,
      select: { status: true, scope: true },
    });
    const updated = await this.prisma.$transaction(async (tx) => {
      const res = await tx.entry.updateMany({
        where: { ...where, revision: body.revision, deletedAt: null },
        data: {
          ...(body.status ? { status: body.status } : {}),
          ...(body.occurredOn ? { occurredOn: toDate(body.occurredOn) } : {}),
          ...(body.ciphertext ? { ciphertext: bytes(body.ciphertext) } : {}),
          revision: { increment: 1 },
        },
      });
      if (res.count === 1 && body.mediaIds) await this.media.attach(tx, actorId, id, body.mediaIds);
      return res;
    });
    if (updated.count === 1) {
      // A shared draft that just got published counts as a new memory for the partner.
      if (before?.scope === 'SHARED' && before.status === 'DRAFT' && body.status === 'PUBLISHED') {
        await this.notifications.sharedMemory(actorId, id);
      }
      return this.get(actorId, id);
    }
    const current = await this.prisma.entry.findFirst({ where });
    if (!current) throw Errors.notFound('Entry');
    if (current.deletedAt) throw Errors.entryDeleted();
    throw Errors.revisionConflict();
  }

  /** Personal → shared: explicit, author-only. Only the DEK wrap changes; content is untouched. */
  async share(actorId: string, id: string, body: ShareEntryRequest): Promise<EntryDto> {
    const space = await this.activeSpace(actorId);
    if (!space || space.id !== body.coupleSpaceId) throw Errors.noCouple();
    if (body.wrapKeyVersion !== space.cskVersion) throw Errors.staleKeyVersion();
    const res = await this.prisma.entry.updateMany({
      where: { id, authorId: actorId, scope: 'PERSONAL', deletedAt: null, revision: body.revision },
      data: {
        scope: 'SHARED',
        coupleSpaceId: space.id,
        wrappedDek: bytes(body.wrappedDek),
        wrapKeyVersion: body.wrapKeyVersion,
        revision: { increment: 1 },
      },
    });
    if (res.count !== 1) await this.explainWriteFailure(actorId, id);
    const entry = await this.get(actorId, id);
    if (entry.status === 'PUBLISHED') await this.notifications.sharedMemory(actorId, id);
    return entry;
  }

  /** Shared → personal: author-only. The partner loses access; reactions and comments are removed. */
  async unshare(actorId: string, id: string, body: UnshareEntryRequest): Promise<EntryDto> {
    const where = await this.writableWhere(actorId, id);
    await this.prisma.$transaction(async (tx) => {
      const res = await tx.entry.updateMany({
        where: { ...where, scope: 'SHARED', deletedAt: null, revision: body.revision },
        data: {
          scope: 'PERSONAL',
          coupleSpaceId: null,
          wrappedDek: bytes(body.wrappedDek),
          wrapKeyVersion: body.wrapKeyVersion,
          revision: { increment: 1 },
        },
      });
      if (res.count !== 1) return;
      await tx.reaction.deleteMany({ where: { entryId: id } });
      await tx.comment.deleteMany({ where: { entryId: id } });
    });
    const entry = await this.prisma.entry.findFirst({
      where: { id, authorId: actorId, scope: 'PERSONAL' },
    });
    if (!entry) await this.explainWriteFailure(actorId, id);
    return this.get(actorId, id);
  }

  private async explainWriteFailure(actorId: string, id: string): Promise<never> {
    const current = await this.prisma.entry.findFirst({ where: { id, authorId: actorId } });
    if (!current) throw Errors.notFound('Entry');
    if (current.deletedAt) throw Errors.entryDeleted();
    throw Errors.revisionConflict();
  }

  /** Move to "Recently deleted". Idempotent. Author only. */
  async softDelete(actorId: string, id: string): Promise<void> {
    const where = await this.writableWhere(actorId, id);
    const entry = await this.prisma.entry.findFirst({ where, select: { deletedAt: true } });
    if (!entry) throw Errors.notFound('Entry');
    if (entry.deletedAt) return;
    await this.prisma.entry.updateMany({
      where: { ...where, deletedAt: null },
      data: { deletedAt: new Date(), revision: { increment: 1 } },
    });
  }

  async restore(actorId: string, id: string): Promise<EntryDto> {
    const where = await this.writableWhere(actorId, id);
    const res = await this.prisma.entry.updateMany({
      where: { ...where, deletedAt: { not: null } },
      data: { deletedAt: null, revision: { increment: 1 } },
    });
    if (res.count === 0 && !(await this.prisma.entry.findFirst({ where })))
      throw Errors.notFound('Entry');
    return this.get(actorId, id);
  }

  /** Permanently delete an entry that is already in Recently deleted. */
  async purge(actorId: string, id: string): Promise<void> {
    const where = { ...(await this.writableWhere(actorId, id)), deletedAt: { not: null } };
    const target = await this.prisma.entry.findFirst({ where, select: { id: true } });
    if (!target) {
      if (!(await this.prisma.entry.findFirst({ where: await this.writableWhere(actorId, id) })))
        throw Errors.notFound('Entry');
      throw Errors.notFound('Deleted entry');
    }
    await this.media.deleteForEntries([target.id]);
    await this.prisma.entry.deleteMany({ where });
  }

  /** Remove entries that have been in Recently deleted for longer than the retention period. */
  async purgeExpired(now = new Date()): Promise<number> {
    const cutoff = new Date(now.getTime() - TRASH_RETENTION_DAYS * 86_400_000);
    const expired = await this.prisma.entry.findMany({
      where: { deletedAt: { lt: cutoff } },
      select: { id: true },
      take: 500,
    });
    const ids = expired.map((e) => e.id);
    await this.media.deleteForEntries(ids);
    const res = await this.prisma.entry.deleteMany({ where: { id: { in: ids } } });
    return res.count;
  }
}
