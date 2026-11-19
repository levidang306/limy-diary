import type {
  AdminReport,
  AdminReportListResponse,
  adminReportListQuerySchema,
  ReportStatus,
} from '@limy/contracts';
import { Injectable } from '@nestjs/common';
import type { z } from 'zod';

import { Errors } from '../common/errors.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AdminActor } from './admin-actor.js';
import { iso, isUuid } from './admin-users.service.js';
import { AuditService } from './audit.service.js';

const person = { select: { id: true, email: true, displayName: true } } as const;
const INCLUDE = {
  reporter: person,
  target: person,
  handledBy: { select: { id: true, email: true } },
} satisfies Prisma.ReportInclude;
type Row = Prisma.ReportGetPayload<{ include: typeof INCLUDE }>;

const STATUSES: ReportStatus[] = ['OPEN', 'IN_REVIEW', 'RESOLVED', 'DISMISSED'];

@Injectable()
export class AdminReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private view(r: Row): AdminReport {
    return {
      id: r.id,
      reporter: r.reporter,
      targetType: r.targetType as AdminReport['targetType'],
      target: r.target,
      reason: r.reason as AdminReport['reason'],
      details: r.details,
      status: r.status,
      adminNote: r.adminNote,
      handledBy: r.handledBy,
      createdAt: r.createdAt.toISOString(),
      resolvedAt: iso(r.resolvedAt),
    };
  }

  /** Oldest first within a status — a queue. */
  async list(q: z.output<typeof adminReportListQuerySchema>): Promise<AdminReportListResponse> {
    const [rows, groups] = await Promise.all([
      this.prisma.report.findMany({
        where: {
          ...(q.status ? { status: q.status } : {}),
          ...(isUuid(q.cursor) ? { id: { gt: q.cursor } } : {}),
        },
        orderBy: { id: 'asc' },
        take: q.limit + 1,
        include: INCLUDE,
      }),
      this.prisma.report.groupBy({ by: ['status'], _count: { _all: true } }),
    ]);
    const items = rows.slice(0, q.limit).map((r) => this.view(r));
    const counts = Object.fromEntries(
      STATUSES.map((s) => [s, groups.find((g) => g.status === s)?._count._all ?? 0]),
    ) as Record<ReportStatus, number>;
    return { items, nextCursor: rows.length > q.limit ? (items.at(-1)?.id ?? null) : null, counts };
  }

  async update(
    actor: AdminActor,
    id: string,
    body: { status: ReportStatus; note?: string },
  ): Promise<AdminReport> {
    return this.prisma.$transaction(async (tx) => {
      const before = await tx.report.findUnique({ where: { id }, select: { status: true } });
      if (!before) throw Errors.notFound('Report');
      const closed = body.status === 'RESOLVED' || body.status === 'DISMISSED';
      const row = await tx.report.update({
        where: { id },
        data: {
          status: body.status,
          handledById: actor.adminId,
          resolvedAt: closed ? new Date() : null,
          ...(body.note !== undefined ? { adminNote: body.note || null } : {}),
        },
        include: INCLUDE,
      });
      await this.audit.record(
        tx,
        actor,
        'report.update',
        { type: 'report', id },
        {
          from: before.status,
          to: body.status,
          noteChanged: body.note !== undefined,
        },
      );
      return this.view(row);
    });
  }
}
