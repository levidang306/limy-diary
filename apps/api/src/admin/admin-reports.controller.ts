import {
  adminReportListQuerySchema,
  adminReportListResponseSchema,
  adminReportSchema,
  adminReportUpdateSchema,
  type AdminReport,
  type AdminReportListResponse,
} from '@limy/contracts';
import { Body, Get, Param, Patch, Query } from '@nestjs/common';
import { z } from 'zod';

import { type AdminActor, AdminController, CurrentAdmin, Requires } from './admin-actor.js';
import { AdminReportsService } from './admin-reports.service.js';

@AdminController('reports')
export class AdminReportsController {
  constructor(private readonly reports: AdminReportsService) {}

  @Requires('manageReports')
  @Get()
  async list(
    @Query({ schema: adminReportListQuerySchema }) q: z.output<typeof adminReportListQuerySchema>,
  ): Promise<AdminReportListResponse> {
    return adminReportListResponseSchema.parse(await this.reports.list(q));
  }

  @Requires('manageReports')
  @Patch(':id')
  async update(
    @CurrentAdmin() admin: AdminActor,
    @Param('id', { schema: z.uuid() }) id: string,
    @Body({ schema: adminReportUpdateSchema }) body: z.output<typeof adminReportUpdateSchema>,
  ): Promise<AdminReport> {
    return adminReportSchema.parse(await this.reports.update(admin, id, body));
  }
}
