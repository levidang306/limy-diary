import { adminAuditListSchema, adminAuditQuerySchema, type AdminAuditList } from '@limy/contracts';
import { Get, Query } from '@nestjs/common';
import type { z } from 'zod';

import { PrismaService } from '../prisma/prisma.service.js';
import { AdminController, Requires } from './admin-actor.js';

@AdminController('audit-log')
export class AdminAuditController {
  constructor(private readonly prisma: PrismaService) {}

  /** Newest first. Cursor = last id seen. */
  @Requires('viewAuditLog')
  @Get()
  async list(
    @Query({ schema: adminAuditQuerySchema }) q: z.output<typeof adminAuditQuerySchema>,
  ): Promise<AdminAuditList> {
    const cursor = q.cursor && /^\d{1,19}$/.test(q.cursor) ? BigInt(q.cursor) : null;
    const rows = await this.prisma.adminAuditLog.findMany({
      where: {
        ...(q.adminId ? { adminId: q.adminId } : {}),
        ...(q.action ? { action: { startsWith: q.action } } : {}),
        ...(q.targetId ? { targetId: q.targetId } : {}),
        ...(cursor !== null ? { id: { lt: cursor } } : {}),
      },
      orderBy: { id: 'desc' },
      take: q.limit + 1,
      include: { admin: { select: { id: true, email: true } } },
    });
    const items = rows.slice(0, q.limit).map((r) => ({
      id: r.id.toString(),
      admin: r.admin,
      action: r.action,
      targetType: r.targetType,
      targetId: r.targetId,
      metadata: (r.metadata ?? {}) as Record<string, string | number | boolean | null>,
      createdAt: r.createdAt.toISOString(),
    }));
    return adminAuditListSchema.parse({
      items,
      nextCursor: rows.length > q.limit ? (items.at(-1)?.id ?? null) : null,
    });
  }
}
