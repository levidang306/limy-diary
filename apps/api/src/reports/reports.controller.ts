import { createReportRequestSchema, type CreateReportResponse } from '@limy/contracts';
import { Body, Controller, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { z } from 'zod';

import { type Actor, CurrentActor } from '../auth/actor.js';
import { ReportsService } from './reports.service.js';

@Controller('reports')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Throttle({ default: { limit: 5, ttl: 60 * 60_000 } })
  @Post()
  create(
    @CurrentActor() actor: Actor,
    @Body({ schema: createReportRequestSchema }) body: z.output<typeof createReportRequestSchema>,
  ): Promise<CreateReportResponse> {
    return this.reports.create(actor.userId, body);
  }
}
