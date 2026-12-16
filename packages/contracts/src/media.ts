/**
 * Encrypted media (docs/API.md "Media", docs/ENCRYPTION.md §5). Clients upload ciphertext straight
 * to object storage with presigned URLs; the API only brokers URLs, sizes, kind and ownership.
 */
import { z } from 'zod';

/** Ceiling for one encrypted file (photos ~0.4 MB, 2-min voice notes ~1.5 MB). */
export const MAX_MEDIA_BYTES = 20 * 1024 * 1024;
export const MAX_THUMB_BYTES = 1024 * 1024;
export const MAX_MEDIA_PER_ENTRY = 10;
export const MAX_VOICE_DURATION_MS = 120_000;

export const mediaKindSchema = z.enum(['PHOTO', 'AUDIO', 'AVATAR']);
export type MediaKind = z.infer<typeof mediaKindSchema>;

export const createUploadsRequestSchema = z.strictObject({
  items: z
    .array(
      z.strictObject({
        /** Client-generated UUID, bound into the media's ciphertext before upload. */
        id: z.uuid(),
        kind: mediaKindSchema.default('PHOTO'),
        byteSize: z.number().int().min(41).max(MAX_MEDIA_BYTES),
        /** Required for PHOTO & AVATAR; 0 allowed for AUDIO (no thumbnail). */
        thumbSize: z.number().int().min(0).max(MAX_THUMB_BYTES),
        durationMs: z.number().int().min(100).max(MAX_VOICE_DURATION_MS).optional(),
      }),
    )
    .min(1)
    .max(MAX_MEDIA_PER_ENTRY),
});
export type CreateUploadsRequest = z.infer<typeof createUploadsRequestSchema>;

export const uploadTargetSchema = z.object({
  id: z.uuid(),
  kind: mediaKindSchema.default('PHOTO'),
  putUrl: z.url(),
  thumbPutUrl: z.url(),
  expiresAt: z.iso.datetime(),
});
export const createUploadsResponseSchema = z.object({ items: z.array(uploadTargetSchema) });
export type UploadTarget = z.infer<typeof uploadTargetSchema>;
export type CreateUploadsResponse = z.infer<typeof createUploadsResponseSchema>;

/** Attached media as returned inside an entry: short-lived signed download URLs for ciphertext. */
export const entryMediaSchema = z.object({
  id: z.uuid(),
  kind: mediaKindSchema.default('PHOTO'),
  position: z.number().int(),
  byteSize: z.number().int(),
  durationMs: z.number().int().nullable().optional(),
  url: z.url(),
  thumbUrl: z.url(),
  expiresAt: z.iso.datetime(),
});
export type EntryMedia = z.infer<typeof entryMediaSchema>;

export const mediaIdsSchema = z.array(z.uuid()).max(MAX_MEDIA_PER_ENTRY);

export const storageUsageSchema = z.object({
  usedBytes: z.number().int(),
  quotaBytes: z.number().int(),
});
export type StorageUsage = z.infer<typeof storageUsageSchema>;

/** Photo metadata kept *inside* the encrypted entry payload (dimensions and captions are private). */
export const payloadMediaSchema = z.object({
  id: z.uuid(),
  w: z.number().int().positive(),
  h: z.number().int().positive(),
  caption: z.string().max(500).optional(),
});
export type PayloadMedia = z.infer<typeof payloadMediaSchema>;

/** Voice note metadata kept *inside* the encrypted entry payload (MIME type & duration are private). */
export const payloadAudioSchema = z.object({
  id: z.uuid(),
  durationMs: z.number().int().positive().max(MAX_VOICE_DURATION_MS),
  mimeType: z.string().max(64).default('audio/mp4'),
  label: z.string().max(120).optional(),
});
export type PayloadAudio = z.infer<typeof payloadAudioSchema>;
