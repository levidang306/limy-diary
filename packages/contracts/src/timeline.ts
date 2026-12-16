/**
 * Memory timeline (docs/API.md "Timeline"). Month/year buckets for the zoomed-out views; the day
 * view is the paginated `GET /entries` feed (`to=` doubles as jump-to-date).
 */
import { z } from 'zod';

import { entryListScopeSchema, entrySchema, entryScopeSchema } from './entries.js';
import { entryMediaSchema } from './media.js';

export const TIMELINE_COVERS_PER_BUCKET = 4;

export const timelineSummaryQuerySchema = z.object({
  scope: entryListScopeSchema.default('ALL'),
  granularity: z.enum(['month', 'year']).default('month'),
});
export type TimelineSummaryQuery = z.input<typeof timelineSummaryQuerySchema>;

export const timelineBucketSchema = z.object({
  /** `YYYY` or `YYYY-MM`. */
  period: z.string().regex(/^\d{4}(-\d{2})?$/),
  /** Published, not deleted entries in the period. */
  entryCount: z.number().int(),
  photoCount: z.number().int(),
  firstDay: z.iso.date(),
  lastDay: z.iso.date(),
  /** Up to 4 of the period's latest entries that have photos — for the collage tile. */
  covers: z.array(entrySchema),
});
export type TimelineBucket = z.infer<typeof timelineBucketSchema>;

export const timelineSummaryResponseSchema = z.object({
  /** Newest first. Periods without entries are left out. */
  buckets: z.array(timelineBucketSchema),
});
export type TimelineSummaryResponse = z.infer<typeof timelineSummaryResponseSchema>;

/** Curated Shared Photo Gallery: fast paginated media-only feed without downloading text-only entries. */
export const timelinePhotosQuerySchema = z.object({
  scope: entryListScopeSchema.default('ALL'),
  cursor: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(80).default(36),
});
export type TimelinePhotosQuery = z.input<typeof timelinePhotosQuerySchema>;

export const timelinePhotoItemSchema = z.object({
  media: entryMediaSchema,
  entryId: z.uuid(),
  authorId: z.uuid(),
  scope: entryScopeSchema,
  occurredOn: z.iso.date(),
  wrappedDek: z.string(),
  wrapKeyVersion: z.number().int(),
});
export type TimelinePhotoItem = z.infer<typeof timelinePhotoItemSchema>;

export const timelinePhotosResponseSchema = z.object({
  items: z.array(timelinePhotoItemSchema),
  nextCursor: z.string().nullable(),
});
export type TimelinePhotosResponse = z.infer<typeof timelinePhotosResponseSchema>;
