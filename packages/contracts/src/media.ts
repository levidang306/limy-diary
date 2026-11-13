/**
 * Encrypted photos (docs/API.md "Media", docs/ENCRYPTION.md §5). Clients upload ciphertext straight
 * to object storage with presigned URLs; the API only brokers URLs, sizes and ownership.
 */
import { z } from 'zod';

/** Ceiling for one encrypted photo. Clients compress to ~0.4 MB, so this is generous. */
export const MAX_MEDIA_BYTES = 20 * 1024 * 1024;
export const MAX_THUMB_BYTES = 1024 * 1024;
export const MAX_MEDIA_PER_ENTRY = 10;

export const createUploadsRequestSchema = z.strictObject({
  items: z
    .array(
      z.strictObject({
        /** Client-generated UUID, bound into the photo's ciphertext before upload. */
        id: z.uuid(),
        byteSize: z.number().int().min(41).max(MAX_MEDIA_BYTES),
        thumbSize: z.number().int().min(41).max(MAX_THUMB_BYTES),
      }),
    )
    .min(1)
    .max(MAX_MEDIA_PER_ENTRY),
});
export type CreateUploadsRequest = z.infer<typeof createUploadsRequestSchema>;

export const uploadTargetSchema = z.object({
  id: z.uuid(),
  putUrl: z.url(),
  thumbPutUrl: z.url(),
  expiresAt: z.iso.datetime(),
});
export const createUploadsResponseSchema = z.object({ items: z.array(uploadTargetSchema) });
export type UploadTarget = z.infer<typeof uploadTargetSchema>;
export type CreateUploadsResponse = z.infer<typeof createUploadsResponseSchema>;

/** Attached photo as returned inside an entry: short-lived signed download URLs for ciphertext. */
export const entryMediaSchema = z.object({
  id: z.uuid(),
  position: z.number().int(),
  byteSize: z.number().int(),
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
