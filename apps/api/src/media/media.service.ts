import {
  MAX_MEDIA_PER_ENTRY,
  type CreateUploadsRequest,
  type EntryMedia,
  type StorageUsage,
  type UploadTarget,
} from '@limy/contracts';
import { Inject, Injectable, Logger } from '@nestjs/common';

import { ENV, type Env } from '../config/env.js';
import { Errors } from '../common/errors.js';
import type { Prisma } from '../generated/prisma/client.js';
import { AppConfigService } from '../app-config/app-config.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { GET_URL_TTL_S, PUT_URL_TTL_S, StorageService } from './storage.service.js';

/** Uploads unfinished, or finished but never attached to an entry, are removed after this long. */
export const ORPHAN_AFTER_MS = 24 * 60 * 60 * 1000;

type Tx = Prisma.TransactionClient;

@Injectable()
export class MediaService {
  private readonly logger = new Logger(MediaService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly config: AppConfigService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async usage(ownerId: string): Promise<StorageUsage> {
    const agg = await this.prisma.media.aggregate({
      where: { ownerId },
      _sum: { byteSize: true, thumbSize: true },
    });
    return {
      usedBytes: (agg._sum.byteSize ?? 0) + (agg._sum.thumbSize ?? 0),
      quotaBytes: await this.config.quotaBytes(),
    };
  }

  /** Reserve space and hand out size-locked presigned PUT URLs (pending uploads count toward the quota). */
  async createUploads(
    ownerId: string,
    body: CreateUploadsRequest,
  ): Promise<{ items: UploadTarget[] }> {
    const incoming = body.items.reduce((n, i) => n + i.byteSize + i.thumbSize, 0);
    const { usedBytes, quotaBytes } = await this.usage(ownerId);
    if (usedBytes + incoming > quotaBytes) throw Errors.quotaExceeded();

    const rows = body.items.map((i) => ({
      id: i.id,
      ownerId,
      objectKey: this.storage.newKey('m'),
      thumbKey: this.storage.newKey('t'),
      byteSize: i.byteSize,
      thumbSize: i.thumbSize,
    }));
    try {
      await this.prisma.media.createMany({ data: rows });
    } catch (err) {
      if ((err as { code?: string }).code === 'P2002') throw Errors.mediaExists();
      throw err;
    }
    const expiresAt = new Date(Date.now() + PUT_URL_TTL_S * 1000).toISOString();
    return {
      items: await Promise.all(
        rows.map(async (r) => ({
          id: r.id,
          putUrl: await this.storage.presignPut(r.objectKey, r.byteSize),
          thumbPutUrl: await this.storage.presignPut(r.thumbKey, r.thumbSize),
          expiresAt,
        })),
      ),
    };
  }

  /** Confirm both objects landed with the declared sizes. Idempotent. */
  async complete(ownerId: string, id: string): Promise<void> {
    const media = await this.prisma.media.findFirst({ where: { id, ownerId } });
    if (!media) throw Errors.notFound('Photo');
    if (media.status === 'READY') return;
    const [full, thumb] = await Promise.all([
      this.storage.size(media.objectKey),
      this.storage.size(media.thumbKey),
    ]);
    if (full !== media.byteSize || thumb !== media.thumbSize) throw Errors.uploadIncomplete();
    await this.prisma.media.update({
      where: { id },
      data: { status: 'READY', readyAt: new Date() },
    });
  }

  /**
   * Make `mediaIds` (in order) the entry's photos. Every id must be the actor's own READY upload that is
   * unattached or already on this entry. Photos dropped from the entry are detached; the sweeper deletes them.
   */
  async attach(tx: Tx, ownerId: string, entryId: string, mediaIds: string[]): Promise<void> {
    if (new Set(mediaIds).size !== mediaIds.length || mediaIds.length > MAX_MEDIA_PER_ENTRY)
      throw Errors.invalidMedia();
    if (mediaIds.length > 0) {
      const ok = await tx.media.count({
        where: {
          id: { in: mediaIds },
          ownerId,
          status: 'READY',
          OR: [{ entryId: null }, { entryId }],
        },
      });
      if (ok !== mediaIds.length) throw Errors.invalidMedia();
    }
    await tx.media.updateMany({
      where: { entryId, id: { notIn: mediaIds } },
      data: { entryId: null, createdAt: new Date(0) }, // backdate so the sweeper removes it promptly
    });
    for (const [position, id] of mediaIds.entries()) {
      await tx.media.update({ where: { id }, data: { entryId, position } });
    }
  }

  /** Signed download URLs for the photos of the given entries, grouped by entry. */
  async forEntries(entryIds: string[]): Promise<Map<string, EntryMedia[]>> {
    const out = new Map<string, EntryMedia[]>();
    if (entryIds.length === 0) return out;
    const rows = await this.prisma.media.findMany({
      where: { entryId: { in: entryIds }, status: 'READY' },
      orderBy: [{ entryId: 'asc' }, { position: 'asc' }],
    });
    const expiresAt = new Date(Date.now() + GET_URL_TTL_S * 1000).toISOString();
    for (const r of rows) {
      const list = out.get(r.entryId!) ?? [];
      list.push({
        id: r.id,
        position: r.position,
        byteSize: r.byteSize,
        url: await this.storage.presignGet(r.objectKey),
        thumbUrl: await this.storage.presignGet(r.thumbKey),
        expiresAt,
      });
      out.set(r.entryId!, list);
    }
    return out;
  }

  /** Delete the photos (objects + rows) of entries that are about to be permanently deleted. */
  async deleteForEntries(entryIds: string[]): Promise<void> {
    if (entryIds.length === 0) return;
    const rows = await this.prisma.media.findMany({ where: { entryId: { in: entryIds } } });
    await this.removeRows(rows);
  }

  /** Every photo a person uploaded (account deletion). */
  async deleteForOwner(ownerId: string): Promise<void> {
    for (;;) {
      const rows = await this.prisma.media.findMany({ where: { ownerId }, take: 500 });
      if (rows.length === 0) return;
      await this.removeRows(rows);
    }
  }

  /** Remove abandoned uploads and detached photos. */
  async sweepOrphans(now = new Date()): Promise<number> {
    const cutoff = new Date(now.getTime() - ORPHAN_AFTER_MS);
    const rows = await this.prisma.media.findMany({
      where: { entryId: null, createdAt: { lt: cutoff } },
      take: 500,
    });
    await this.removeRows(rows);
    return rows.length;
  }

  private async removeRows(
    rows: { id: string; objectKey: string; thumbKey: string }[],
  ): Promise<void> {
    if (rows.length === 0) return;
    // Objects first: a crash in between leaves rows the sweeper retries, never unreferenced objects.
    await this.storage.delete(rows.flatMap((r) => [r.objectKey, r.thumbKey]));
    await this.prisma.media.deleteMany({ where: { id: { in: rows.map((r) => r.id) } } });
  }
}
