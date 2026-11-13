/**
 * Diary entries (docs/API.md "Entries", docs/ENCRYPTION.md §6.6).
 * The server sees only metadata (date, status, scope, timestamps) and opaque ciphertext.
 */
import { z } from 'zod';

import { wrappedKeySchema } from './keys.js';
import { entryMediaSchema, mediaIdsSchema, payloadMediaSchema } from './media.js';

export const entryScopeSchema = z.enum(['PERSONAL', 'SHARED']);
export const entryStatusSchema = z.enum(['DRAFT', 'PUBLISHED']);
export type EntryScope = z.infer<typeof entryScopeSchema>;
export type EntryStatus = z.infer<typeof entryStatusSchema>;

/** Calendar date YYYY-MM-DD in the writer's local time. */
const dateOnly = z.iso.date();

/** Sealed entry payload, base64url. 256 KiB of ciphertext is plenty for text (photos live elsewhere). */
export const MAX_ENTRY_CIPHERTEXT_B64 = Math.ceil((256 * 1024 * 4) / 3);
const ciphertext = z
  .string()
  .regex(/^[A-Za-z0-9_-]+$/, 'must be base64url')
  .min(70)
  .max(MAX_ENTRY_CIPHERTEXT_B64, 'entry is too long');

export const createEntryRequestSchema = z.strictObject({
  /** Client-generated UUID: lets the ciphertext be bound to its id before upload, and makes retries idempotent. */
  id: z.uuid(),
  /** Shared entries arrive with couple spaces (M6). */
  scope: z.literal('PERSONAL'),
  status: entryStatusSchema,
  occurredOn: dateOnly,
  ciphertext,
  wrappedDek: wrappedKeySchema,
  wrapKeyVersion: z.number().int().min(1),
  /** Uploaded (READY) photos to attach, in display order. */
  mediaIds: mediaIdsSchema.default([]),
});
export type CreateEntryRequest = z.infer<typeof createEntryRequestSchema>;

export const updateEntryRequestSchema = z
  .strictObject({
    /** Optimistic concurrency: the revision the client edited. Mismatch → 409 REVISION_CONFLICT. */
    revision: z.number().int().min(1),
    status: entryStatusSchema.optional(),
    occurredOn: dateOnly.optional(),
    ciphertext: ciphertext.optional(),
    /** Replaces the attached photos (order = display order). Omit to leave them unchanged. */
    mediaIds: mediaIdsSchema.optional(),
  })
  .refine(
    (v) =>
      v.status !== undefined ||
      v.occurredOn !== undefined ||
      v.ciphertext !== undefined ||
      v.mediaIds !== undefined,
    'Nothing to update',
  );
export type UpdateEntryRequest = z.infer<typeof updateEntryRequestSchema>;

export const entrySchema = z.object({
  id: z.uuid(),
  authorId: z.uuid(),
  scope: entryScopeSchema,
  status: entryStatusSchema,
  occurredOn: dateOnly,
  ciphertext: z.string(),
  wrappedDek: z.string(),
  wrapKeyVersion: z.number().int(),
  revision: z.number().int(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  deletedAt: z.iso.datetime().nullable(),
  media: z.array(entryMediaSchema),
});
export type Entry = z.infer<typeof entrySchema>;

export const listEntriesQuerySchema = z.object({
  status: entryStatusSchema.default('PUBLISHED'),
  /** `true` lists "Recently deleted" (soft-deleted, purged after 30 days). */
  deleted: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  from: dateOnly.optional(),
  to: dateOnly.optional(),
  cursor: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
export type ListEntriesQuery = z.input<typeof listEntriesQuerySchema>;

export const entryListResponseSchema = z.object({
  items: z.array(entrySchema),
  nextCursor: z.string().nullable(),
});
export type EntryListResponse = z.infer<typeof entryListResponseSchema>;

export const entryDaysQuerySchema = z.object({ from: dateOnly, to: dateOnly });
export const entryDaysResponseSchema = z.object({
  days: z.array(z.object({ date: dateOnly, count: z.number().int() })),
});
export type EntryDaysResponse = z.infer<typeof entryDaysResponseSchema>;

export const TRASH_RETENTION_DAYS = 30;

/** Mood ids (mirrors @limy/design `moods`). */
export const moodSchema = z.enum(['great', 'good', 'okay', 'low', 'bad']);

/**
 * The plaintext inside `ciphertext` — never sent to the server unencrypted.
 * Versioned so later milestones (photos, captions) can extend it.
 */
export const entryPayloadSchema = z.object({
  v: z.literal(1),
  title: z.string().max(200).optional(),
  body: z.string().max(100_000),
  mood: moodSchema.optional(),
  /** Photos in display order; ids match the entry's `media`. */
  media: z.array(payloadMediaSchema).max(10).optional(),
});
export type EntryPayload = z.infer<typeof entryPayloadSchema>;
