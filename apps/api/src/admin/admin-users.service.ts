import type {
  AdminUserDetail,
  AdminUserListResponse,
  adminUserListQuerySchema,
  UserStatus,
} from '@limy/contracts';
import { Inject, Injectable } from '@nestjs/common';
import { z } from 'zod';

import { AppConfigService } from '../app-config/app-config.service.js';
import { Errors } from '../common/errors.js';
import { ENV, type Env } from '../config/env.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AdminActor } from './admin-actor.js';
import { AuditService } from './audit.service.js';

export const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null);
export const isUuid = (s: string | undefined): s is string => !!s && z.uuid().safeParse(s).success;

/** Metadata about people — never their diary. Suspension and deletion end every session at once. */
@Injectable()
export class AdminUsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly config: AppConfigService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async list(q: z.output<typeof adminUserListQuerySchema>): Promise<AdminUserListResponse> {
    const search = q.q?.trim();
    const where: Prisma.UserWhereInput = {
      ...(q.status ? { status: q.status } : {}),
      ...(search
        ? isUuid(search)
          ? { id: search }
          : { email: { contains: search, mode: 'insensitive' } }
        : {}),
      ...(isUuid(q.cursor) ? { id: { lt: q.cursor } } : {}),
    };
    if (search && isUuid(search) && isUuid(q.cursor)) where.id = search; // single-id search ignores the cursor
    const rows = await this.prisma.user.findMany({
      where,
      orderBy: { id: 'desc' }, // UUIDv7: newest first
      take: q.limit + 1,
      select: {
        id: true,
        email: true,
        displayName: true,
        status: true,
        emailVerifiedAt: true,
        createdAt: true,
        sessions: { select: { lastUsedAt: true }, orderBy: { lastUsedAt: 'desc' }, take: 1 },
      },
    });
    const items = rows.slice(0, q.limit).map((u) => ({
      id: u.id,
      email: u.email,
      displayName: u.displayName,
      status: u.status,
      emailVerified: !!u.emailVerifiedAt,
      createdAt: u.createdAt.toISOString(),
      lastActiveAt: iso(u.sessions[0]?.lastUsedAt),
    }));
    return { items, nextCursor: rows.length > q.limit ? (items.at(-1)?.id ?? null) : null };
  }

  async detail(id: string): Promise<AdminUserDetail> {
    const now = new Date();
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: {
        oauthAccounts: { select: { provider: true } },
        keys: { select: { userId: true } },
        sessions: {
          where: { revokedAt: null, expiresAt: { gt: now } },
          select: { platform: true, lastUsedAt: true },
          orderBy: { lastUsedAt: 'desc' },
        },
      },
    });
    if (!user) throw Errors.notFound('User');

    const [lastUse, entryGroups, deleted, media, membership, filed, about, history, quotaBytes] =
      await Promise.all([
        this.prisma.session.aggregate({ where: { userId: id }, _max: { lastUsedAt: true } }),
        this.prisma.entry.groupBy({
          by: ['scope', 'status'],
          where: { authorId: id, deletedAt: null },
          _count: { _all: true },
        }),
        this.prisma.entry.count({ where: { authorId: id, deletedAt: { not: null } } }),
        this.prisma.media.aggregate({
          where: { ownerId: id },
          _sum: { byteSize: true, thumbSize: true },
          _count: { _all: true },
        }),
        this.prisma.coupleMember.findFirst({
          where: { userId: id, leftAt: null },
          include: {
            coupleSpace: {
              include: {
                members: {
                  where: { leftAt: null, userId: { not: id } },
                  include: { user: { select: { id: true, email: true, displayName: true } } },
                },
              },
            },
          },
        }),
        this.prisma.report.count({ where: { reporterId: id } }),
        this.prisma.report.count({ where: { targetId: id } }),
        this.prisma.adminAuditLog.findMany({
          where: { targetType: 'user', targetId: id },
          orderBy: { id: 'desc' },
          take: 20,
          include: { admin: { select: { email: true } } },
        }),
        this.config.quotaBytes(),
      ]);

    const count = (scope: string, status: string) =>
      entryGroups.find((g) => g.scope === scope && g.status === status)?._count._all ?? 0;
    const partner = membership?.coupleSpace.members[0]?.user ?? null;

    return {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      status: user.status,
      emailVerified: !!user.emailVerifiedAt,
      createdAt: user.createdAt.toISOString(),
      lastActiveAt: iso(lastUse._max.lastUsedAt), // signed-out sessions count too
      locale: user.locale,
      timezone: user.timezone,
      signInMethods: [
        ...(user.passwordHash ? (['PASSWORD'] as const) : []),
        ...(user.oauthAccounts.some((a) => a.provider === 'GOOGLE') ? (['GOOGLE'] as const) : []),
      ],
      diaryKeysSetUp: !!user.keys,
      devices: user.sessions.map((s) => ({
        platform: s.platform,
        lastUsedAt: s.lastUsedAt.toISOString(),
      })),
      entries: {
        personal: count('PERSONAL', 'PUBLISHED'),
        shared: count('SHARED', 'PUBLISHED'),
        drafts: count('PERSONAL', 'DRAFT') + count('SHARED', 'DRAFT'),
        recentlyDeleted: deleted,
      },
      storage: {
        bytes: (media._sum.byteSize ?? 0) + (media._sum.thumbSize ?? 0),
        photos: media._count._all,
        quotaBytes,
      },
      couple: membership
        ? {
            id: membership.coupleSpaceId,
            status: membership.coupleSpace.status,
            joinedAt: membership.joinedAt.toISOString(),
            partner,
          }
        : null,
      reportsFiled: filed,
      reportsAbout: about,
      deletionRequestedAt: iso(user.deletionRequestedAt),
      deletionDueAt: iso(user.deletionDueAt),
      history: history.map((h) => {
        const meta = (h.metadata ?? {}) as Record<string, unknown>;
        return {
          action: h.action,
          adminEmail: h.admin.email,
          reason: typeof meta.reason === 'string' ? meta.reason : null,
          at: h.createdAt.toISOString(),
        };
      }),
    };
  }

  /** Suspend: no sign-in, no API use; data kept. Ends all sessions and forgets push tokens. */
  suspend(actor: AdminActor, id: string, reason: string) {
    return this.transition(actor, id, ['ACTIVE'], 'SUSPENDED', 'user.suspend', reason);
  }

  /** Back to ACTIVE. Undoing a scheduled deletion is SUPER_ADMIN only (checked by the caller's capability). */
  reactivate(actor: AdminActor, id: string, reason: string) {
    const from: UserStatus[] =
      actor.role === 'SUPER_ADMIN' ? ['SUSPENDED', 'PENDING_DELETION'] : ['SUSPENDED'];
    return this.transition(actor, id, from, 'ACTIVE', 'user.reactivate', reason);
  }

  /** Schedule deletion (GDPR). The account is locked now; the purge job removes it after the grace period. */
  scheduleDeletion(actor: AdminActor, id: string, reason: string) {
    return this.transition(
      actor,
      id,
      ['ACTIVE', 'SUSPENDED'],
      'PENDING_DELETION',
      'user.schedule_deletion',
      reason,
    );
  }

  private async transition(
    actor: AdminActor,
    id: string,
    from: UserStatus[],
    to: UserStatus,
    action: string,
    reason: string,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.findUnique({ where: { id }, select: { status: true } });
      if (!user) throw Errors.notFound('User');
      const res = await tx.user.updateMany({
        where: { id, status: { in: from } },
        data: {
          status: to,
          deletionRequestedAt:
            to === 'PENDING_DELETION' ? new Date() : to === 'ACTIVE' ? null : undefined,
          deletionDueAt:
            to === 'PENDING_DELETION'
              ? new Date(Date.now() + this.env.DELETION_GRACE_DAYS * 86_400_000)
              : to === 'ACTIVE'
                ? null
                : undefined,
        },
      });
      if (res.count !== 1) {
        throw Errors.invalidState(
          user.status === 'PENDING_DELETION' && to === 'ACTIVE'
            ? 'Only a super admin can cancel a scheduled deletion'
            : `This account is ${user.status.toLowerCase().replace('_', ' ')}`,
        );
      }
      if (to !== 'ACTIVE') {
        await tx.session.updateMany({
          where: { userId: id, revokedAt: null },
          data: {
            revokedAt: new Date(),
            revokedReason: to === 'SUSPENDED' ? 'suspended' : 'deletion',
          },
        });
        await tx.pushDevice.deleteMany({ where: { userId: id } });
      }
      await this.audit.record(
        tx,
        actor,
        action,
        { type: 'user', id },
        {
          reason,
          from: user.status,
          to,
        },
      );
    });
  }
}
