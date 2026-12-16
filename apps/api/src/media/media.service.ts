import {
  MAX_MEDIA_PER_ENTRY,
  type CreateUploadsRequest,
  type EntryMedia,
  type StorageUsage,
  type UploadTarget,
} from '@limy/contracts';
import { Injectable } from '@nestjs/common';

import { Errors } from '../common/errors.js';
import type { Media, Prisma } from '../generated/prisma/client.js';
import { AppConfigService } from '../app-config/app-config.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { GET_URL_TTL_S, PUT_URL_TTL_S, StorageService } from './storage.service.js';

/** Uploads unfinished, or finished but never attached to an entry, are removed after this long. */
export const ORPHAN_AFTER_MS = 24 * 60 * 60 * 1000;

type Tx = Prisma.TransactionClient;

@Injectable()
export class MediaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly config: AppConfigService,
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
      kind: i.kind,
      objectKey: this.storage.newKey(i.kind === 'AUDIO' ? 'a' : i.kind === 'AVATAR' ? 'v' : 'm'),
      thumbKey: this.storage.newKey('t'),
      byteSize: i.byteSize,
      thumbSize: i.kind === 'AUDIO' ? 0 : i.thumbSize,
      durationMs: i.kind === 'AUDIO' ? (i.durationMs ?? null) : null,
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
        rows.map(async (r) => {
          const putUrl = await this.storage.presignPut(r.objectKey, r.byteSize);
          const thumbPutUrl =
            r.thumbSize > 0 ? await this.storage.presignPut(r.thumbKey, r.thumbSize) : putUrl;
          return {
            id: r.id,
            kind: r.kind,
            putUrl,
            thumbPutUrl,
            expiresAt,
          };
        }),
      ),
    };
  }

  /** Confirm uploaded object(s) landed with the declared sizes. Idempotent. */
  async complete(ownerId: string, id: string): Promise<void> {
    const media = await this.prisma.media.findFirst({ where: { id, ownerId } });
    if (!media) throw Errors.notFound('Media');
    if (media.status === 'READY') return;
    if (media.thumbSize > 0) {
      const [full, thumb] = await Promise.all([
        this.storage.size(media.objectKey),
        this.storage.size(media.thumbKey),
      ]);
      if (full !== media.byteSize || thumb !== media.thumbSize) throw Errors.uploadIncomplete();
    } else {
      const full = await this.storage.size(media.objectKey);
      if (full !== media.byteSize) throw Errors.uploadIncomplete();
    }
    await this.prisma.media.update({
      where: { id },
      data: { status: 'READY', readyAt: new Date() },
    });
  }

  /**
   * Make `mediaIds` (in order) the entry's attached media (photos + voice notes). Every id must be
   * the actor's own READY non-avatar upload that is unattached or already on this entry.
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
          kind: { in: ['PHOTO', 'AUDIO'] },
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

  /** Presign a batch of media rows concurrently (eliminates sequential presignGet bottleneck). */
  async presignRows(
    rows: Pick<
      Media,
      'id' | 'kind' | 'position' | 'byteSize' | 'thumbSize' | 'durationMs' | 'objectKey' | 'thumbKey'
    >[],
  ): Promise<EntryMedia[]> {
    if (rows.length === 0) return [];
    const expiresAt = new Date(Date.now() + GET_URL_TTL_S * 1000).toISOString();
    return Promise.all(
      rows.map(async (r) => {
        const [url, thumbUrl] =
          r.thumbSize > 0
            ? await Promise.all([
                this.storage.presignGet(r.objectKey),
                this.storage.presignGet(r.thumbKey),
              ])
            : [await this.storage.presignGet(r.objectKey), null];
        return {
          id: r.id,
          kind: r.kind,
          position: r.position,
          byteSize: r.byteSize,
          durationMs: r.durationMs,
          url,
          thumbUrl: thumbUrl ?? url,
          expiresAt,
        };
      }),
    );
  }

  /** Signed download URLs for the media of the given entries, grouped by entry. */
  async forEntries(entryIds: string[]): Promise<Map<string, EntryMedia[]>> {
    const out = new Map<string, EntryMedia[]>();
    if (entryIds.length === 0) return out;
    const rows = await this.prisma.media.findMany({
      where: { entryId: { in: entryIds }, status: 'READY' },
      orderBy: [{ entryId: 'asc' }, { position: 'asc' }],
    });
    const signed = await this.presignRows(rows);
    for (let i = 0; i < rows.length; i++) {
      const entryId = rows[i]!.entryId!;
      const list = out.get(entryId) ?? [];
      list.push(signed[i]!);
      out.set(entryId, list);
    }
    return out;
  }

  /** Signed download URLs for an encrypted avatar media row. */
  async presignAvatarUrls(
    row: Pick<Media, 'objectKey' | 'thumbKey' | 'thumbSize'>,
  ): Promise<{ url: string; thumbUrl: string; expiresAt: string }> {
    const expiresAt = new Date(Date.now() + GET_URL_TTL_S * 1000).toISOString();
    const [url, thumbUrl] =
      row.thumbSize > 0
        ? await Promise.all([
            this.storage.presignGet(row.objectKey),
            this.storage.presignGet(row.thumbKey),
          ])
        : [await this.storage.presignGet(row.objectKey), null];
    return { url, thumbUrl: thumbUrl ?? url, expiresAt };
  }

  /** Delete specific media rows by id (e.g. replaced avatars). */
  async deleteByIds(ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    const rows = await this.prisma.media.findMany({ where: { id: { in: ids } } });
    await this.removeRows(rows);
  }

  /** Delete the media (objects + rows) of entries that are about to be permanently deleted. */
  async deleteForEntries(entryIds: string[]): Promise<void> {
    if (entryIds.length === 0) return;
    const rows = await this.prisma.media.findMany({ where: { entryId: { in: entryIds } } });
    await this.removeRows(rows);
  }

  /** Every media file a person uploaded (account deletion). */
  async deleteForOwner(ownerId: string): Promise<void> {
    for (;;) {
      const rows = await this.prisma.media.findMany({ where: { ownerId }, take: 500 });
      if (rows.length === 0) return;
      await this.removeRows(rows);
    }
  }

  /** Remove abandoned uploads and detached photos (never active user avatars). */
  async sweepOrphans(now = new Date()): Promise<number> {
    const cutoff = new Date(now.getTime() - ORPHAN_AFTER_MS);
    const rows = await this.prisma.media.findMany({
      where: { entryId: null, avatarOwner: { is: null }, createdAt: { lt: cutoff } },
      take: 500,
    });
    await this.removeRows(rows);
    return rows.length;
  }

  private async removeRows(
    rows: { id: string; objectKey: string; thumbKey: string; thumbSize?: number }[],
  ): Promise<void> {
    if (rows.length === 0) return;
    // Objects first: a crash in between leaves rows the sweeper retries, never unreferenced objects.
    const keys = rows.flatMap((r) => (r.thumbSize === 0 ? [r.objectKey] : [r.objectKey, r.thumbKey]));
    await this.storage.delete(keys);
    await this.prisma.media.deleteMany({ where: { id: { in: rows.map((r) => r.id) } } });
  }
}
