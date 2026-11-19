import type { AdminAccount, AdminEnrollLink, AdminRole } from '@limy/contracts';
import { Injectable } from '@nestjs/common';

import { Errors } from '../common/errors.js';
import type { AdminUser, Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AdminActor } from './admin-actor.js';
import { AdminAuthService } from './admin-auth.service.js';
import { AdminSessions } from './admin-sessions.service.js';
import { iso } from './admin-users.service.js';
import { AuditService } from './audit.service.js';

export function accountView(a: AdminUser): AdminAccount {
  return {
    id: a.id,
    email: a.email,
    displayName: a.displayName,
    role: a.role,
    status: a.disabledAt ? 'DISABLED' : a.passwordHash ? 'ACTIVE' : 'INVITED',
    lastLoginAt: iso(a.lastLoginAt),
    createdAt: a.createdAt.toISOString(),
  };
}

/** Admin accounts (SUPER_ADMIN). Invites and resets hand out a one-time enrolment link. */
@Injectable()
export class AdminAccountsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AdminAuthService,
    private readonly sessions: AdminSessions,
    private readonly audit: AuditService,
  ) {}

  async list(): Promise<AdminAccount[]> {
    const rows = await this.prisma.adminUser.findMany({ orderBy: { createdAt: 'asc' } });
    return rows.map(accountView);
  }

  /** Create an invited admin. Used by the API and by the bootstrap CLI (actor = null). */
  async create(
    actor: AdminActor | null,
    input: { email: string; displayName: string; role: AdminRole },
    tx?: Prisma.TransactionClient,
  ): Promise<AdminEnrollLink> {
    const run = async (t: Prisma.TransactionClient) => {
      if (await t.adminUser.findUnique({ where: { email: input.email } }))
        throw Errors.adminExists();
      const created = await t.adminUser.create({
        data: { ...input, createdById: actor?.adminId ?? null },
      });
      const link = await this.auth.issueEnrollment(t, created.id);
      await this.audit.record(
        t,
        actor ?? { adminId: created.id, ip: undefined },
        'admin.create',
        {
          type: 'admin',
          id: created.id,
        },
        { role: input.role, via: actor ? 'dashboard' : 'cli' },
      );
      const admin = await t.adminUser.findUniqueOrThrow({ where: { id: created.id } });
      return {
        admin: accountView(admin),
        enrollUrl: link.url,
        expiresAt: link.expiresAt.toISOString(),
      };
    };
    return tx ? run(tx) : this.prisma.$transaction(run);
  }

  async update(
    actor: AdminActor,
    id: string,
    body: { role?: AdminRole; disabled?: boolean },
  ): Promise<AdminAccount> {
    if (id === actor.adminId) throw Errors.invalidState('You can’t change your own account here');
    return this.prisma.$transaction(async (tx) => {
      const before = await tx.adminUser.findUnique({ where: { id } });
      if (!before) throw Errors.notFound('Admin');
      const after = await tx.adminUser.update({
        where: { id },
        data: {
          ...(body.role ? { role: body.role } : {}),
          ...(body.disabled !== undefined
            ? { disabledAt: body.disabled ? (before.disabledAt ?? new Date()) : null }
            : {}),
        },
      });
      await this.assertSuperAdminLeft(tx);
      if (after.disabledAt || after.role !== before.role) await this.sessions.revokeAll(tx, id);
      await this.audit.record(
        tx,
        actor,
        'admin.update',
        { type: 'admin', id },
        {
          fromRole: before.role,
          toRole: after.role,
          disabled: !!after.disabledAt,
        },
      );
      return accountView(after);
    });
  }

  /** New password + authenticator via a fresh enrolment link (lost phone, forgotten password). */
  async reset(actor: AdminActor, id: string): Promise<AdminEnrollLink> {
    if (id === actor.adminId)
      throw Errors.invalidState('Ask another super admin to reset your account');
    return this.prisma.$transaction(async (tx) => {
      const before = await tx.adminUser.findUnique({ where: { id } });
      if (!before) throw Errors.notFound('Admin');
      if (before.disabledAt) throw Errors.invalidState('Re-enable this admin first');
      const link = await this.auth.issueEnrollment(tx, id);
      await this.audit.record(tx, actor, 'admin.reset', { type: 'admin', id });
      const admin = await tx.adminUser.findUniqueOrThrow({ where: { id } });
      return {
        admin: accountView(admin),
        enrollUrl: link.url,
        expiresAt: link.expiresAt.toISOString(),
      };
    });
  }

  private async assertSuperAdminLeft(tx: Prisma.TransactionClient): Promise<void> {
    const n = await tx.adminUser.count({
      where: { role: 'SUPER_ADMIN', disabledAt: null, passwordHash: { not: null } },
    });
    if (n === 0) throw Errors.invalidState('Limy needs at least one active super admin');
  }
}
