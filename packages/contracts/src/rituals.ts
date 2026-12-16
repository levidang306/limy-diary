/**
 * Couple rituals, daily presence, milestones, bucket list, and time-capsule letters.
 * All user-authored content is sealed end-to-end with the Couple Space Key (CSK) or a per-item DEK.
 * The server only sees minimal metadata needed for reveal gates, countdown sorting, and unlock dates.
 */
import { z } from 'zod';

import { entryScopeSchema, moodSchema } from './entries.js';
import { wrappedKeySchema } from './keys.js';

const isoDate = z.iso.date();

const cipher = (max: number) =>
  z
    .string()
    .regex(/^[A-Za-z0-9_-]+$/, 'must be base64url')
    .min(60)
    .max(max);

// ---- 1. Mutual Daily Questions (Reveal When Both Answer) --------------------------------

export const dailyAnswerItemSchema = z.object({
  id: z.uuid(),
  promptDate: isoDate,
  promptId: z.string().min(1).max(64),
  authorId: z.uuid(),
  ciphertext: z.string(),
  cskVersion: z.number().int(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type DailyAnswerItem = z.infer<typeof dailyAnswerItemSchema>;

export const dailyQuestionQuerySchema = z.object({
  date: isoDate,
  promptId: z.string().min(1).max(64).optional(),
});
export type DailyQuestionQuery = z.input<typeof dailyQuestionQuerySchema>;

export const submitDailyAnswerRequestSchema = z.strictObject({
  promptDate: isoDate,
  promptId: z.string().min(1).max(64),
  ciphertext: cipher(16_000),
  cskVersion: z.number().int().min(1),
});
export type SubmitDailyAnswerRequest = z.infer<typeof submitDailyAnswerRequestSchema>;

/** Plaintext inside a daily question answer (sealed with CSK). */
export const dailyAnswerPayloadSchema = z.object({
  v: z.literal(1),
  text: z.string().min(1).max(4000),
  mood: moodSchema.optional(),
});
export type DailyAnswerPayload = z.infer<typeof dailyAnswerPayloadSchema>;

/**
 * Server-enforced reveal gate: `partnerAnswer` is ALWAYS null until the requesting user has
 * submitted their own answer for `promptDate`.
 */
export const dailyQuestionStatusSchema = z.object({
  promptDate: isoDate,
  promptId: z.string(),
  myAnswer: dailyAnswerItemSchema.nullable(),
  partnerAnswered: z.boolean(),
  bothAnswered: z.boolean(),
  partnerAnswer: dailyAnswerItemSchema.nullable(),
});
export type DailyQuestionStatus = z.infer<typeof dailyQuestionStatusSchema>;

export const dailyQuestionHistoryResponseSchema = z.object({
  items: z.array(dailyQuestionStatusSchema),
});
export type DailyQuestionHistoryResponse = z.infer<typeof dailyQuestionHistoryResponseSchema>;

// ---- 2. Live Mood & Timezone Pulse + Quick Love Notes -----------------------------------

export const couplePulseItemSchema = z.object({
  userId: z.uuid(),
  ciphertext: z.string(),
  cskVersion: z.number().int(),
  updatedAt: z.iso.datetime(),
});
export type CouplePulseItem = z.infer<typeof couplePulseItemSchema>;

export const upsertPulseRequestSchema = z.strictObject({
  ciphertext: cipher(4_000),
  cskVersion: z.number().int().min(1),
});
export type UpsertPulseRequest = z.infer<typeof upsertPulseRequestSchema>;

/** Plaintext inside a partner pulse (sealed with CSK). */
export const pulsePayloadSchema = z.object({
  v: z.literal(1),
  mood: moodSchema,
  note: z.string().max(140).optional(),
  /** Minutes offset from UTC (e.g. +420 for UTC+7 Vietnam, -480 for PST) for LDR local time display. */
  tzOffsetMinutes: z.number().int().min(-720).max(840).optional(),
});
export type PulsePayload = z.infer<typeof pulsePayloadSchema>;

export const couplePulsesResponseSchema = z.object({
  items: z.array(couplePulseItemSchema),
});
export type CouplePulsesResponse = z.infer<typeof couplePulsesResponseSchema>;

export const loveNoteSchema = z.object({
  id: z.uuid(),
  authorId: z.uuid(),
  ciphertext: z.string(),
  cskVersion: z.number().int(),
  createdAt: z.iso.datetime(),
  seenAt: z.iso.datetime().nullable(),
});
export type LoveNote = z.infer<typeof loveNoteSchema>;

export const createLoveNoteRequestSchema = z.strictObject({
  id: z.uuid(),
  ciphertext: cipher(8_000),
  cskVersion: z.number().int().min(1),
});
export type CreateLoveNoteRequest = z.infer<typeof createLoveNoteRequestSchema>;

export const loveNotePayloadSchema = z.object({
  v: z.literal(1),
  text: z.string().min(1).max(600),
  mood: moodSchema.optional(),
});
export type LoveNotePayload = z.infer<typeof loveNotePayloadSchema>;

export const loveNoteListResponseSchema = z.object({
  items: z.array(loveNoteSchema),
});
export type LoveNoteListResponse = z.infer<typeof loveNoteListResponseSchema>;

// ---- 3. Milestones, LDR Visit Countdowns & Shared Bucket List ---------------------------

export const milestoneKindSchema = z.enum(['REUNION', 'ANNIVERSARY', 'BIRTHDAY', 'CUSTOM']);
export type MilestoneKind = z.infer<typeof milestoneKindSchema>;

export const milestoneRecurrenceSchema = z.enum(['ONCE', 'YEARLY']);
export type MilestoneRecurrence = z.infer<typeof milestoneRecurrenceSchema>;

export const coupleMilestoneItemSchema = z.object({
  id: z.uuid(),
  createdById: z.uuid(),
  kind: milestoneKindSchema,
  targetDate: isoDate,
  recurrence: milestoneRecurrenceSchema,
  pinned: z.boolean(),
  ciphertext: z.string(),
  cskVersion: z.number().int(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type CoupleMilestoneItem = z.infer<typeof coupleMilestoneItemSchema>;

export const createMilestoneRequestSchema = z.strictObject({
  id: z.uuid(),
  kind: milestoneKindSchema.default('CUSTOM'),
  targetDate: isoDate,
  recurrence: milestoneRecurrenceSchema.default('ONCE'),
  pinned: z.boolean().default(false),
  ciphertext: cipher(4_000),
  cskVersion: z.number().int().min(1),
});
export type CreateMilestoneRequest = z.infer<typeof createMilestoneRequestSchema>;

export const updateMilestoneRequestSchema = z.strictObject({
  kind: milestoneKindSchema.optional(),
  targetDate: isoDate.optional(),
  recurrence: milestoneRecurrenceSchema.optional(),
  pinned: z.boolean().optional(),
  ciphertext: cipher(4_000).optional(),
  cskVersion: z.number().int().min(1).optional(),
});
export type UpdateMilestoneRequest = z.infer<typeof updateMilestoneRequestSchema>;

export const milestonePayloadSchema = z.object({
  v: z.literal(1),
  title: z.string().min(1).max(120),
  note: z.string().max(400).optional(),
});
export type MilestonePayload = z.infer<typeof milestonePayloadSchema>;

export const milestoneListResponseSchema = z.object({
  items: z.array(coupleMilestoneItemSchema),
});
export type MilestoneListResponse = z.infer<typeof milestoneListResponseSchema>;

export const bucketStatusSchema = z.enum(['OPEN', 'DONE']);
export type BucketStatus = z.infer<typeof bucketStatusSchema>;

export const coupleBucketItemSchema = z.object({
  id: z.uuid(),
  createdById: z.uuid(),
  status: bucketStatusSchema,
  completedAt: z.iso.datetime().nullable(),
  linkedEntryId: z.uuid().nullable(),
  ciphertext: z.string(),
  cskVersion: z.number().int(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type CoupleBucketItem = z.infer<typeof coupleBucketItemSchema>;

export const createBucketItemRequestSchema = z.strictObject({
  id: z.uuid(),
  ciphertext: cipher(4_000),
  cskVersion: z.number().int().min(1),
});
export type CreateBucketItemRequest = z.infer<typeof createBucketItemRequestSchema>;

export const updateBucketItemRequestSchema = z.strictObject({
  status: bucketStatusSchema.optional(),
  linkedEntryId: z.uuid().nullable().optional(),
  ciphertext: cipher(4_000).optional(),
  cskVersion: z.number().int().min(1).optional(),
});
export type UpdateBucketItemRequest = z.infer<typeof updateBucketItemRequestSchema>;

export const bucketItemPayloadSchema = z.object({
  v: z.literal(1),
  title: z.string().min(1).max(140),
  category: z.enum(['date', 'travel', 'home', 'reunion', 'dream']).optional(),
  note: z.string().max(400).optional(),
});
export type BucketItemPayload = z.infer<typeof bucketItemPayloadSchema>;

export const bucketListResponseSchema = z.object({
  items: z.array(coupleBucketItemSchema),
});
export type BucketListResponse = z.infer<typeof bucketListResponseSchema>;

// ---- 4. Time-Capsule Letters (Server-Enforced Unlock Date + E2EE) -----------------------

export const timeCapsuleSchema = z.object({
  id: z.uuid(),
  authorId: z.uuid(),
  scope: entryScopeSchema,
  coupleSpaceId: z.uuid().nullable(),
  /** Calendar date YYYY-MM-DD when the server releases the ciphertext. */
  unlockOn: isoDate,
  isUnlocked: z.boolean(),
  openedAt: z.iso.datetime().nullable(),
  /** Optional short cover hint sealed with CSK (or UMK for personal) so envelopes have a label while locked. */
  hintCipher: z.string().nullable(),
  /** Null until `unlockOn <= today`. */
  ciphertext: z.string().nullable(),
  wrappedDek: z.string().nullable(),
  wrapKeyVersion: z.number().int(),
  createdAt: z.iso.datetime(),
});
export type TimeCapsule = z.infer<typeof timeCapsuleSchema>;

export const createTimeCapsuleRequestSchema = z
  .strictObject({
    id: z.uuid(),
    scope: entryScopeSchema,
    coupleSpaceId: z.uuid().optional(),
    unlockOn: isoDate,
    hintCipher: cipher(2_000).optional(),
    ciphertext: cipher(128_000),
    wrappedDek: wrappedKeySchema,
    wrapKeyVersion: z.number().int().min(1),
  })
  .refine((v) => (v.scope === 'SHARED') === !!v.coupleSpaceId, {
    message: 'coupleSpaceId is required for shared capsules and forbidden for personal ones',
    path: ['coupleSpaceId'],
  });
export type CreateTimeCapsuleRequest = z.infer<typeof createTimeCapsuleRequestSchema>;

export const timeCapsulePayloadSchema = z.object({
  v: z.literal(1),
  title: z.string().min(1).max(160),
  body: z.string().min(1).max(40_000),
});
export type TimeCapsulePayload = z.infer<typeof timeCapsulePayloadSchema>;

export const timeCapsuleHintPayloadSchema = z.object({
  v: z.literal(1),
  hint: z.string().min(1).max(120),
});
export type TimeCapsuleHintPayload = z.infer<typeof timeCapsuleHintPayloadSchema>;

export const timeCapsuleListResponseSchema = z.object({
  items: z.array(timeCapsuleSchema),
});
export type TimeCapsuleListResponse = z.infer<typeof timeCapsuleListResponseSchema>;

// ---- Pure Date / Countdown Helpers (Unit-Tested) ----------------------------------------

export interface CountdownComputation {
  /** 0 = today, positive = days until target, negative = days since past one-time event. */
  daysDelta: number;
  /** Next occurrence date YYYY-MM-DD (for YEARLY recurrences, rolls forward to this/next year). */
  nextDate: string;
  isToday: boolean;
  isPast: boolean;
}

function parseUtcDay(day: string): number {
  const [y, m, d] = day.split('-').map(Number);
  return Date.UTC(y!, m! - 1, d!);
}

function formatUtcDay(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/**
 * Computes exact whole-day countdown to a milestone or LDR reunion date.
 * YEARLY milestones automatically advance to the next upcoming calendar occurrence.
 */
export function computeCountdownDays(
  targetDate: string,
  recurrence: MilestoneRecurrence,
  todayStr = new Date().toISOString().slice(0, 10),
): CountdownComputation {
  const todayMs = parseUtcDay(todayStr);
  if (recurrence === 'ONCE') {
    const targetMs = parseUtcDay(targetDate);
    const daysDelta = Math.round((targetMs - todayMs) / 86_400_000);
    return {
      daysDelta,
      nextDate: targetDate,
      isToday: daysDelta === 0,
      isPast: daysDelta < 0,
    };
  }

  const [ty] = todayStr.split('-').map(Number);
  const [, tm, td] = targetDate.split('-').map(Number);
  let candidateMs = Date.UTC(ty!, tm! - 1, td!);
  if (candidateMs < todayMs) {
    candidateMs = Date.UTC(ty! + 1, tm! - 1, td!);
  }
  const daysDelta = Math.round((candidateMs - todayMs) / 86_400_000);
  return {
    daysDelta,
    nextDate: formatUtcDay(candidateMs),
    isToday: daysDelta === 0,
    isPast: false,
  };
}

/**
 * Formats a partner's current local clock string from their encrypted UTC offset in minutes.
 * Useful for long-distance couples across time zones without exposing timezone to the server.
 */
export function formatPartnerLocalTime(
  tzOffsetMinutes: number,
  nowMs = Date.now(),
  locale = 'en',
): string {
  const shifted = new Date(nowMs + tzOffsetMinutes * 60_000);
  const hours = shifted.getUTCHours();
  const minutes = shifted.getUTCMinutes();
  if (locale.toLowerCase().startsWith('vi')) {
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
  }
  const period = hours >= 12 ? 'PM' : 'AM';
  const h12 = hours % 12 || 12;
  return `${h12}:${String(minutes).padStart(2, '0')} ${period}`;
}
