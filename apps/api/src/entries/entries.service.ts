import {
  TRASH_RETENTION_DAYS,
  type CreateEntryRequest,
  type Entry as EntryDto,
  type EntryDaysResponse,
  type EntryListResponse,
  type UpdateEntryRequest,
} from '@limy/contracts';
import { Injectable } from '@nestjs/common';

import { Errors } from '../common/errors.js';
import type { Entry, Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

const bytes = (b64: string) => Buffer.from(b64, 'base64url');
const b64 = (buf: Uint8Array) => Buffer.from(buf).toString('base64url');
const toDate = (day: string) => new Date(`${day}T00:00:00.000Z`);
const toDay = (d: Date) => d.toISOString().slice(0, 10);

export function toEntryDto(e: Entry): EntryDto {
  return {
    id: e.id,
    authorId: e.authorId,
    scope: e.scope,
    status: e.status,
    occurredOn: toDay(e.occurredOn),
    ciphertext: b64(e.ciphertext),
    wrappedDek: b64(e.wrappedDek),
    wrapKeyVersion: e.wrapKeyVersion,
    revision: e.revision,
    createdAt: e.createdAt.toISOString(),
    updatedAt: e.updatedAt.toISOString(),
    deletedAt: e.deletedAt?.toISOString() ?? null,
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
 * Personal diary storage. Every query is scoped to the author in the WHERE clause itself
 * (SECURITY.md §3: never fetch-then-filter). Shared entries (M6) will widen the read rule to
 * "active members of the entry's couple space" here, in one place.
 */
@Injectable()
export class EntriesService {
  constructor(private readonly prisma: PrismaService) {}

  private ownedWhere(actorId: string, id?: string): Prisma.EntryWhereInput {
    return { ...(id ? { id } : {}), authorId: actorId, scope: 'PERSONAL' };
  }

  async list(
    actorId: string,
    q: {
      status: 'DRAFT' | 'PUBLISHED';
      deleted: boolean;
      from?: string;
      to?: string;
      cursor?: string;
      limit: number;
    },
  ): Promise<EntryListResponse> {
    const cursor = q.cursor ? decodeCursor(q.cursor) : null;
    const where: Prisma.EntryWhereInput = {
      ...this.ownedWhere(actorId),
      ...(q.deleted ? { deletedAt: { not: null } } : { deletedAt: null, status: q.status }),
      ...(q.from || q.to
        ? {
            occurredOn: {
              ...(q.from ? { gte: toDate(q.from) } : {}),
              ...(q.to ? { lte: toDate(q.to) } : {}),
            },
          }
        : {}),
      ...(cursor
        ? {
            OR: [
              { occurredOn: { lt: toDate(cursor.o) } },
              { occurredOn: toDate(cursor.o), id: { lt: cursor.i } },
            ],
          }
        : {}),
    };
    const rows = await this.prisma.entry.findMany({
      where,
      orderBy: [{ occurredOn: 'desc' }, { id: 'desc' }],
      take: q.limit + 1,
    });
    const page = rows.slice(0, q.limit);
    const last = page.at(-1);
    return {
      items: page.map(toEntryDto),
      nextCursor:
        rows.length > q.limit && last
          ? encodeCursor({ o: toDay(last.occurredOn), i: last.id })
          : null,
    };
  }

  /** Days in a range that have published entries — for calendar dots. No ciphertext. */
  async days(actorId: string, from: string, to: string): Promise<EntryDaysResponse> {
    const groups = await this.prisma.entry.groupBy({
      by: ['occurredOn'],
      where: {
        ...this.ownedWhere(actorId),
        status: 'PUBLISHED',
        deletedAt: null,
        occurredOn: { gte: toDate(from), lte: toDate(to) },
      },
      _count: { _all: true },
      orderBy: { occurredOn: 'asc' },
    });
    return { days: groups.map((g) => ({ date: toDay(g.occurredOn), count: g._count._all })) };
  }

  async get(actorId: string, id: string): Promise<EntryDto> {
    const entry = await this.prisma.entry.findFirst({ where: this.ownedWhere(actorId, id) });
    if (!entry) throw Errors.notFound('Entry');
    return toEntryDto(entry);
  }

  async create(actorId: string, body: CreateEntryRequest): Promise<EntryDto> {
    const keys = await this.prisma.userKeys.findUnique({
      where: { userId: actorId },
      select: { umkVersion: true },
    });
    if (!keys) throw Errors.keysNotSet();

    const existing = await this.prisma.entry.findUnique({ where: { id: body.id } });
    if (existing) {
      // Idempotent retry of the same upload (e.g. the response was lost on a flaky connection).
      if (existing.authorId === actorId && b64(existing.ciphertext) === body.ciphertext)
        return toEntryDto(existing);
      throw Errors.entryExists();
    }
    try {
      const entry = await this.prisma.entry.create({
        data: {
          id: body.id,
          authorId: actorId,
          scope: 'PERSONAL',
          status: body.status,
          occurredOn: toDate(body.occurredOn),
          ciphertext: bytes(body.ciphertext),
          wrappedDek: bytes(body.wrappedDek),
          wrapKeyVersion: body.wrapKeyVersion,
        },
      });
      return toEntryDto(entry);
    } catch (err) {
      if ((err as { code?: string }).code === 'P2002') throw Errors.entryExists();
      throw err;
    }
  }

  async update(actorId: string, id: string, body: UpdateEntryRequest): Promise<EntryDto> {
    const updated = await this.prisma.entry.updateMany({
      where: { ...this.ownedWhere(actorId, id), revision: body.revision, deletedAt: null },
      data: {
        ...(body.status ? { status: body.status } : {}),
        ...(body.occurredOn ? { occurredOn: toDate(body.occurredOn) } : {}),
        ...(body.ciphertext ? { ciphertext: bytes(body.ciphertext) } : {}),
        revision: { increment: 1 },
      },
    });
    if (updated.count === 1) return this.get(actorId, id);
    const current = await this.prisma.entry.findFirst({ where: this.ownedWhere(actorId, id) });
    if (!current) throw Errors.notFound('Entry');
    if (current.deletedAt) throw Errors.entryDeleted();
    throw Errors.revisionConflict();
  }

  /** Move to "Recently deleted". Idempotent. */
  async softDelete(actorId: string, id: string): Promise<void> {
    const entry = await this.prisma.entry.findFirst({
      where: this.ownedWhere(actorId, id),
      select: { deletedAt: true },
    });
    if (!entry) throw Errors.notFound('Entry');
    if (entry.deletedAt) return;
    await this.prisma.entry.updateMany({
      where: { ...this.ownedWhere(actorId, id), deletedAt: null },
      data: { deletedAt: new Date(), revision: { increment: 1 } },
    });
  }

  async restore(actorId: string, id: string): Promise<EntryDto> {
    const res = await this.prisma.entry.updateMany({
      where: { ...this.ownedWhere(actorId, id), deletedAt: { not: null } },
      data: { deletedAt: null, revision: { increment: 1 } },
    });
    if (res.count === 0) await this.get(actorId, id); // 404 if not theirs; otherwise it wasn't deleted
    return this.get(actorId, id);
  }

  /** Permanently delete an entry that is already in Recently deleted. */
  async purge(actorId: string, id: string): Promise<void> {
    const res = await this.prisma.entry.deleteMany({
      where: { ...this.ownedWhere(actorId, id), deletedAt: { not: null } },
    });
    if (res.count === 0) {
      await this.get(actorId, id); // 404 when not theirs
      throw Errors.notFound('Deleted entry');
    }
  }

  /** Remove entries that have been in Recently deleted for longer than the retention period. */
  async purgeExpired(now = new Date()): Promise<number> {
    const cutoff = new Date(now.getTime() - TRASH_RETENTION_DAYS * 86_400_000);
    const res = await this.prisma.entry.deleteMany({ where: { deletedAt: { lt: cutoff } } });
    return res.count;
  }
}
