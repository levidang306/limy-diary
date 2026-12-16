/**
 * Couple Date Planner, Saved Date Spots & Memory Map, and Partner "Forget-me-not" Notes.
 * All user-authored details are sealed end-to-end with the Couple Space Key (CSK).
 * The server only sees minimal metadata needed for city grouping, status filtering, and quota checks.
 */
import { z } from 'zod';

const isoDate = z.iso.date();

const cipher = (max: number) =>
  z
    .string()
    .regex(/^[A-Za-z0-9_-]+$/, 'must be base64url')
    .min(60)
    .max(max);

// ---- 1. Saved Date Spots & Couple Memory Map --------------------------------------------

export const vnCityCodeSchema = z.enum(['HCM', 'HN', 'DN', 'DL', 'OTHER']);
export type VnCityCode = z.infer<typeof vnCityCodeSchema>;

export const dateVibeSchema = z.enum([
  'romantic',
  'quiet',
  'foodie',
  'workshop',
  'chill',
  'night',
]);
export type DateVibe = z.infer<typeof dateVibeSchema>;

export const budgetTierSchema = z.enum(['LOW', 'MID', 'HIGH']);
export type BudgetTier = z.infer<typeof budgetTierSchema>;

export const placeStatusSchema = z.enum(['WISHLIST', 'VISITED']);
export type PlaceStatus = z.infer<typeof placeStatusSchema>;

export const couplePlaceItemSchema = z.object({
  id: z.uuid(),
  coupleSpaceId: z.uuid(),
  createdById: z.uuid(),
  cityCode: vnCityCodeSchema,
  status: placeStatusSchema,
  visitedAt: isoDate.nullable(),
  linkedEntryId: z.uuid().nullable(),
  ciphertext: z.string(),
  cskVersion: z.number().int(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type CouplePlaceItem = z.infer<typeof couplePlaceItemSchema>;

export const createCouplePlaceRequestSchema = z.strictObject({
  id: z.uuid(),
  cityCode: vnCityCodeSchema.default('HCM'),
  status: placeStatusSchema.default('WISHLIST'),
  visitedAt: isoDate.nullable().optional(),
  ciphertext: cipher(16_000),
  cskVersion: z.number().int().min(1),
});
export type CreateCouplePlaceRequest = z.infer<typeof createCouplePlaceRequestSchema>;

export const updateCouplePlaceRequestSchema = z.strictObject({
  cityCode: vnCityCodeSchema.optional(),
  status: placeStatusSchema.optional(),
  visitedAt: isoDate.nullable().optional(),
  linkedEntryId: z.uuid().nullable().optional(),
  ciphertext: cipher(16_000).optional(),
  cskVersion: z.number().int().min(1).optional(),
});
export type UpdateCouplePlaceRequest = z.infer<typeof updateCouplePlaceRequestSchema>;

export const couplePlacePayloadSchema = z.object({
  v: z.literal(1),
  name: z.string().min(1).max(120),
  district: z.string().max(80).optional(),
  address: z.string().max(240).optional(),
  vibe: dateVibeSchema.default('romantic'),
  budgetTier: budgetTierSchema.default('MID'),
  /** Relative map pin position (0..100) for the couple memory map visual. */
  mapX: z.number().min(5).max(95).optional(),
  mapY: z.number().min(5).max(95).optional(),
  rating: z.number().int().min(1).max(5).optional(),
  note: z.string().max(500).optional(),
  curatedSpotId: z.string().max(64).optional(),
});
export type CouplePlacePayload = z.infer<typeof couplePlacePayloadSchema>;

export const couplePlaceListResponseSchema = z.object({
  items: z.array(couplePlaceItemSchema),
});
export type CouplePlaceListResponse = z.infer<typeof couplePlaceListResponseSchema>;

// ---- 2. Date Itinerary Planner ----------------------------------------------------------

export const datePlanStatusSchema = z.enum(['PLANNED', 'DONE']);
export type DatePlanStatus = z.infer<typeof datePlanStatusSchema>;

export const datePlanOccasionSchema = z.enum([
  'weekend',
  'anniversary',
  'first_date',
  'surprise',
  'makeup',
  'ldr',
]);
export type DatePlanOccasion = z.infer<typeof datePlanOccasionSchema>;

export const datePlanStopSchema = z.object({
  id: z.string().min(1).max(64),
  time: z.string().min(1).max(16),
  title: z.string().min(1).max(140),
  address: z.string().max(200).optional(),
  costVnd: z.number().int().min(0).max(500_000_000).optional(),
  note: z.string().max(300).optional(),
});
export type DatePlanStop = z.infer<typeof datePlanStopSchema>;

export const datePlanChecklistItemSchema = z.object({
  id: z.string().min(1).max(64),
  text: z.string().min(1).max(140),
  done: z.boolean(),
});
export type DatePlanChecklistItem = z.infer<typeof datePlanChecklistItemSchema>;

export const datePlanItemSchema = z.object({
  id: z.uuid(),
  coupleSpaceId: z.uuid(),
  createdById: z.uuid(),
  plannedDate: isoDate,
  status: datePlanStatusSchema,
  ciphertext: z.string(),
  cskVersion: z.number().int(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type DatePlanItem = z.infer<typeof datePlanItemSchema>;

export const createDatePlanRequestSchema = z.strictObject({
  id: z.uuid(),
  plannedDate: isoDate,
  status: datePlanStatusSchema.default('PLANNED'),
  ciphertext: cipher(32_000),
  cskVersion: z.number().int().min(1),
});
export type CreateDatePlanRequest = z.infer<typeof createDatePlanRequestSchema>;

export const updateDatePlanRequestSchema = z.strictObject({
  plannedDate: isoDate.optional(),
  status: datePlanStatusSchema.optional(),
  ciphertext: cipher(32_000).optional(),
  cskVersion: z.number().int().min(1).optional(),
});
export type UpdateDatePlanRequest = z.infer<typeof updateDatePlanRequestSchema>;

export const datePlanPayloadSchema = z.object({
  v: z.literal(1),
  title: z.string().min(1).max(140),
  occasion: datePlanOccasionSchema.default('weekend'),
  cityCode: vnCityCodeSchema.default('HCM'),
  budgetVnd: z.number().int().min(0).max(500_000_000).optional(),
  stops: z.array(datePlanStopSchema).max(12),
  checklist: z.array(datePlanChecklistItemSchema).max(20).default([]),
});
export type DatePlanPayload = z.infer<typeof datePlanPayloadSchema>;

export const datePlanListResponseSchema = z.object({
  items: z.array(datePlanItemSchema),
});
export type DatePlanListResponse = z.infer<typeof datePlanListResponseSchema>;

// ---- 3. Partner "Forget-me-not" Notes (Hồ sơ ghi nhớ về người ấy) -----------------------

export const partnerNoteCategorySchema = z.enum([
  'FOOD',
  'SIZES',
  'DISLIKES',
  'WISHLIST',
  'CARE',
]);
export type PartnerNoteCategory = z.infer<typeof partnerNoteCategorySchema>;

export const partnerNoteItemSchema = z.object({
  id: z.uuid(),
  coupleSpaceId: z.uuid(),
  authorId: z.uuid(),
  subjectUserId: z.uuid(),
  category: partnerNoteCategorySchema,
  ciphertext: z.string(),
  cskVersion: z.number().int(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type PartnerNoteItem = z.infer<typeof partnerNoteItemSchema>;

export const createPartnerNoteRequestSchema = z.strictObject({
  id: z.uuid(),
  subjectUserId: z.uuid(),
  category: partnerNoteCategorySchema,
  ciphertext: cipher(8_000),
  cskVersion: z.number().int().min(1),
});
export type CreatePartnerNoteRequest = z.infer<typeof createPartnerNoteRequestSchema>;

export const updatePartnerNoteRequestSchema = z.strictObject({
  category: partnerNoteCategorySchema.optional(),
  ciphertext: cipher(8_000).optional(),
  cskVersion: z.number().int().min(1).optional(),
});
export type UpdatePartnerNoteRequest = z.infer<typeof updatePartnerNoteRequestSchema>;

export const partnerNotePayloadSchema = z.object({
  v: z.literal(1),
  label: z.string().min(1).max(80),
  detail: z.string().min(1).max(400),
});
export type PartnerNotePayload = z.infer<typeof partnerNotePayloadSchema>;

export const partnerNoteListResponseSchema = z.object({
  items: z.array(partnerNoteItemSchema),
});
export type PartnerNoteListResponse = z.infer<typeof partnerNoteListResponseSchema>;

// ---- Safe External Maps Helper ----------------------------------------------------------

/**
 * Builds an HTTPS-only Google Maps search URL for a date spot.
 * Encodes all parameters safely so arbitrary place text cannot inject schemes or URL segments.
 */
export function buildGoogleMapsSearchUrl(name: string, address?: string): string {
  const parts = [name.trim(), address?.trim() ?? ''].filter(Boolean);
  const query = encodeURIComponent(parts.join(', '));
  return `https://www.google.com/maps/search/?api=1&query=${query}`;
}
