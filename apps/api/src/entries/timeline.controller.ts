import {
  timelinePhotosQuerySchema,
  timelineSummaryQuerySchema,
  type TimelinePhotosResponse,
  type TimelineSummaryResponse,
} from '@limy/contracts';
import { Controller, Get, Query } from '@nestjs/common';
import type { z } from 'zod';

import { type Actor, CurrentActor } from '../auth/actor.js';
import { EntriesService } from './entries.service.js';

@Controller('timeline')
export class TimelineController {
  constructor(private readonly entries: EntriesService) {}

  /** Month/year buckets with counts and collage covers (docs/API.md "Timeline"). */
  @Get('summary')
  summary(
    @CurrentActor() actor: Actor,
    @Query({ schema: timelineSummaryQuerySchema })
    query: z.output<typeof timelineSummaryQuerySchema>,
  ): Promise<TimelineSummaryResponse> {
    return this.entries.timelineSummary(actor.userId, query.scope, query.granularity);
  }

  /** Curated Shared Photo Gallery: fast paginated media-only feed. */
  @Get('photos')
  photos(
    @CurrentActor() actor: Actor,
    @Query({ schema: timelinePhotosQuerySchema })
    query: z.output<typeof timelinePhotosQuerySchema>,
  ): Promise<TimelinePhotosResponse> {
    return this.entries.timelinePhotos(actor.userId, query.scope, query.cursor, query.limit);
  }
}
