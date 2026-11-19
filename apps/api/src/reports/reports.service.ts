import type { CreateReportRequest, CreateReportResponse } from '@limy/contracts';
import { Injectable } from '@nestjs/common';

import { Errors } from '../common/errors.js';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  /** PARTNER reports are about the reporter's current partner, resolved here (never client-supplied). */
  async create(
    reporterId: string,
    body: Required<CreateReportRequest>,
  ): Promise<CreateReportResponse> {
    let targetId: string | null = null;
    if (body.targetType === 'PARTNER') {
      const me = await this.prisma.coupleMember.findFirst({
        where: { userId: reporterId, leftAt: null },
        select: { coupleSpaceId: true },
      });
      const partner = me
        ? await this.prisma.coupleMember.findFirst({
            where: { coupleSpaceId: me.coupleSpaceId, leftAt: null, userId: { not: reporterId } },
            select: { userId: true },
          })
        : null;
      if (!partner) throw Errors.noCouple();
      targetId = partner.userId;
    }
    const report = await this.prisma.report.create({
      data: {
        reporterId,
        targetType: body.targetType,
        targetId,
        reason: body.reason,
        details: body.details,
      },
    });
    return { id: report.id, createdAt: report.createdAt.toISOString() };
  }
}
