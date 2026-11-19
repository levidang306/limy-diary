import type {
  AdminCoupleDetail,
  AdminCoupleListResponse,
  AdminCoupleSummary,
  adminCoupleListQuerySchema,
} from '@limy/contracts';
import { Injectable } from '@nestjs/common';
import type { z } from 'zod';

import { Errors } from '../common/errors.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { iso, isUuid } from './admin-users.service.js';

const SUMMARY = {
  members: {
    orderBy: { joinedAt: 'asc' },
    select: {
      userId: true,
      role: true,
      joinedAt: true,
      leftAt: true,
      user: { select: { email: true, displayName: true } },
    },
  },
  _count: { select: { entries: { where: { scope: 'SHARED', deletedAt: null } } } },
} satisfies Prisma.CoupleSpaceInclude;

type Row = Prisma.CoupleSpaceGetPayload<{ include: typeof SUMMARY }>;

/** Couple spaces as metadata: who, since when, how many shared memories. Never the space's profile. */
@Injectable()
export class AdminCouplesService {
  constructor(private readonly prisma: PrismaService) {}

  private summary(c: Row): AdminCoupleSummary {
    return {
      id: c.id,
      status: c.status,
      createdAt: c.createdAt.toISOString(),
      archivedAt: iso(c.archivedAt),
      members: c.members.map((m) => ({
        userId: m.userId,
        email: m.user.email,
        displayName: m.user.displayName,
        role: m.role,
        joinedAt: m.joinedAt.toISOString(),
        leftAt: iso(m.leftAt),
      })),
      sharedEntries: c._count.entries,
    };
  }

  /** Newest first. Space ids are client-generated (not time-ordered), so the cursor is `createdAt_id`. */
  async list(q: z.output<typeof adminCoupleListQuerySchema>): Promise<AdminCoupleListResponse> {
    const [at, cid] = q.cursor?.split('_') ?? [];
    const after =
      at && isUuid(cid) && !Number.isNaN(Date.parse(at)) ? { at: new Date(at), id: cid } : null;
    const rows = await this.prisma.coupleSpace.findMany({
      where: {
        ...(q.status ? { status: q.status } : {}),
        ...(after
          ? {
              OR: [{ createdAt: { lt: after.at } }, { createdAt: after.at, id: { lt: after.id } }],
            }
          : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: q.limit + 1,
      include: SUMMARY,
    });
    const page = rows.slice(0, q.limit);
    const last = page.at(-1);
    return {
      items: page.map((r) => this.summary(r)),
      nextCursor:
        rows.length > q.limit && last ? `${last.createdAt.toISOString()}_${last.id}` : null,
    };
  }

  async detail(id: string): Promise<AdminCoupleDetail> {
    const c = await this.prisma.coupleSpace.findUnique({ where: { id }, include: SUMMARY });
    if (!c) throw Errors.notFound('Couple space');
    const [pendingInvites, photos, last] = await Promise.all([
      this.prisma.coupleInvite.count({
        where: { coupleSpaceId: id, status: 'PENDING', expiresAt: { gt: new Date() } },
      }),
      this.prisma.media.count({
        where: { status: 'READY', entry: { coupleSpaceId: id, scope: 'SHARED', deletedAt: null } },
      }),
      this.prisma.entry.findFirst({
        where: { coupleSpaceId: id, scope: 'SHARED', status: 'PUBLISHED', deletedAt: null },
        orderBy: { createdAt: 'desc' },
        select: { createdAt: true },
      }),
    ]);
    return {
      ...this.summary(c),
      needsKeyRotation: c.needsKeyRotation,
      keyVersion: c.cskVersion,
      pendingInvites,
      sharedPhotos: photos,
      lastSharedAt: iso(last?.createdAt),
    };
  }
}
