/**
 * Diary entries (docs/API.md "Entries", docs/ENCRYPTION.md §6.6).
 * The server sees only metadata (date, status, scope, timestamps) and opaque ciphertext.
 */
import { z } from 'zod';

import { wrappedKeySchema } from './keys.js';
import {
  entryMediaSchema,
  mediaIdsSchema,
  payloadAudioSchema,
  payloadMediaSchema,
} from './media.js';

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

export const createEntryRequestSchema = z
  .strictObject({
    /** Client-generated UUID: lets the ciphertext be bound to its id before upload, and makes retries idempotent. */
    id: z.uuid(),
    /** PERSONAL: DEK wrapped with the author's UMK. SHARED: DEK wrapped with the couple key (CSK). */
    scope: entryScopeSchema,
    /** Required for SHARED (must be the caller's active space); forbidden for PERSONAL. */
    coupleSpaceId: z.uuid().optional(),
    status: entryStatusSchema,
    occurredOn: dateOnly,
    ciphertext,
    wrappedDek: wrappedKeySchema,
    wrapKeyVersion: z.number().int().min(1),
    /** Uploaded (READY) photos & voice notes to attach, in display order. */
    mediaIds: mediaIdsSchema.default([]),
  })
  .refine((v) => (v.scope === 'SHARED') === !!v.coupleSpaceId, {
    message: 'coupleSpaceId is required for shared entries and not allowed for personal ones',
    path: ['coupleSpaceId'],
  });
export type CreateEntryRequest = z.infer<typeof createEntryRequestSchema>;

export const updateEntryRequestSchema = z
  .strictObject({
    /** Optimistic concurrency: the revision the client edited. Mismatch → 409 REVISION_CONFLICT. */
    revision: z.number().int().min(1),
    status: entryStatusSchema.optional(),
    occurredOn: dateOnly.optional(),
    ciphertext: ciphertext.optional(),
    /** Replaces the attached photos/voice notes (order = display order). Omit to leave them unchanged. */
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

/** Partner's side-by-side reflection on a shared entry, sealed with the entry's DEK. */
export const entryPerspectiveSchema = z.object({
  id: z.uuid(),
  entryId: z.uuid(),
  authorId: z.uuid(),
  ciphertext: z.string(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type EntryPerspective = z.infer<typeof entryPerspectiveSchema>;

export const upsertPerspectiveRequestSchema = z.strictObject({
  ciphertext: z
    .string()
    .regex(/^[A-Za-z0-9_-]+$/, 'must be base64url')
    .min(60)
    .max(32_000),
});
export type UpsertPerspectiveRequest = z.infer<typeof upsertPerspectiveRequestSchema>;

/** Plaintext inside a partner perspective ciphertext (sealed with the entry's DEK). */
export const perspectivePayloadSchema = z.object({
  v: z.literal(1),
  text: z.string().min(1).max(10_000),
  mood: z.enum(['great', 'good', 'okay', 'low', 'bad']).optional(),
});
export type PerspectivePayload = z.infer<typeof perspectivePayloadSchema>;

export const entrySchema = z.object({
  id: z.uuid(),
  authorId: z.uuid(),
  scope: entryScopeSchema,
  coupleSpaceId: z.uuid().nullable(),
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
  /** Shared entries only (empty for personal ones). */
  reactions: z.array(z.object({ userId: z.uuid(), kind: z.string() })),
  commentCount: z.number().int(),
  /** Both-sides partner reflections on shared entries (optional for backward compatibility). */
  perspectives: z.array(entryPerspectiveSchema).default([]),
});
export type Entry = z.infer<typeof entrySchema>;

/** PERSONAL = my own personal entries; SHARED = everything in my active couple space; ALL = both. */
export const entryListScopeSchema = z.enum(['PERSONAL', 'SHARED', 'ALL']);

export const listEntriesQuerySchema = z.object({
  scope: entryListScopeSchema.default('PERSONAL'),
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

/** O(1) On-This-Day server query: matches past years (or prior months on same day) using plaintext occurredOn. */
export const onThisDayQuerySchema = z.object({
  date: dateOnly,
  scope: entryListScopeSchema.default('ALL'),
});
export type OnThisDayQuery = z.input<typeof onThisDayQuerySchema>;
export const onThisDayResponseSchema = z.object({
  items: z.array(entrySchema),
});
export type OnThisDayResponse = z.infer<typeof onThisDayResponseSchema>;

export const entryDaysQuerySchema = z.object({
  from: dateOnly,
  to: dateOnly,
  scope: entryListScopeSchema.default('PERSONAL'),
});
export const entryDaysResponseSchema = z.object({
  days: z.array(z.object({ date: dateOnly, count: z.number().int() })),
});
export type EntryDaysResponse = z.infer<typeof entryDaysResponseSchema>;

export const TRASH_RETENTION_DAYS = 30;

/** Mood ids (mirrors @limy/design `moods`). */
export const moodSchema = z.enum(['great', 'good', 'okay', 'low', 'bad']);

/**
 * The plaintext inside `ciphertext` — never sent to the server unencrypted.
 * Versioned so later milestones (photos, voice notes, captions) can extend it.
 */
export const entryPayloadSchema = z.object({
  v: z.literal(1),
  title: z.string().max(200).optional(),
  body: z.string().max(100_000),
  mood: moodSchema.optional(),
  /** Photos in display order; ids match the entry's `media`. */
  media: z.array(payloadMediaSchema).max(10).optional(),
  /** Voice notes attached to this memory; ids match the entry's `media` with kind = AUDIO. */
  audio: z.array(payloadAudioSchema).max(3).optional(),
});
export type EntryPayload = z.infer<typeof entryPayloadSchema>;

// ---- sharing ---------------------------------------------------------------------

/** Personal → shared (author only, explicit): the DEK is re-wrapped with the CSK; content is untouched. */
export const shareEntryRequestSchema = z.strictObject({
  revision: z.number().int().min(1),
  coupleSpaceId: z.uuid(),
  wrappedDek: wrappedKeySchema,
  wrapKeyVersion: z.number().int().min(1),
});
export type ShareEntryRequest = z.infer<typeof shareEntryRequestSchema>;

/** Shared → personal (author only): DEK re-wrapped with the UMK; reactions and comments are removed. */
export const unshareEntryRequestSchema = z.strictObject({
  revision: z.number().int().min(1),
  wrappedDek: wrappedKeySchema,
  wrapKeyVersion: z.number().int().min(1),
});
export type UnshareEntryRequest = z.infer<typeof unshareEntryRequestSchema>;

// ---- reactions & comments (shared entries) --------------------------------------------

export const reactionKindSchema = z.enum(['heart', 'hug', 'laugh', 'wow', 'cry']);
export type ReactionKind = z.infer<typeof reactionKindSchema>;
export const REACTION_EMOJI: Record<ReactionKind, string> = {
  heart: '❤️',
  hug: '🤗',
  laugh: '😂',
  wow: '😮',
  cry: '🥲',
};

const commentCipher = z
  .string()
  .regex(/^[A-Za-z0-9_-]+$/, 'must be base64url')
  .min(60)
  .max(12_000);

export const createCommentRequestSchema = z.strictObject({
  id: z.uuid(),
  ciphertext: commentCipher,
});
export type CreateCommentRequest = z.infer<typeof createCommentRequestSchema>;
export const updateCommentRequestSchema = z.strictObject({ ciphertext: commentCipher });
export type UpdateCommentRequest = z.infer<typeof updateCommentRequestSchema>;

export const commentSchema = z.object({
  id: z.uuid(),
  entryId: z.uuid(),
  authorId: z.uuid(),
  ciphertext: z.string(),
  createdAt: z.iso.datetime(),
  editedAt: z.iso.datetime().nullable(),
});
export type Comment = z.infer<typeof commentSchema>;
export const commentListResponseSchema = z.object({ items: z.array(commentSchema) });

/** Plaintext inside a comment's ciphertext (sealed with the entry's DEK). */
export const commentPayloadSchema = z.object({
  v: z.literal(1),
  text: z.string().min(1).max(2000),
});
export type CommentPayload = z.infer<typeof commentPayloadSchema>;
