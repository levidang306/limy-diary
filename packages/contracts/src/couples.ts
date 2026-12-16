/**
 * Couple spaces (docs/API.md "Couple space", docs/ENCRYPTION.md §6.5–6.7).
 * The server brokers membership and opaque key blobs; it can never open the Couple Space Key.
 */
import { z } from 'zod';

import { wrappedKeySchema } from './keys.js';

const b64 = (min: number, max: number) =>
  z
    .string()
    .regex(/^[A-Za-z0-9_-]+$/, 'must be base64url')
    .min(min)
    .max(max);
const b64Bytes = (bytes: number) => b64(Math.ceil((bytes * 4) / 3), Math.ceil((bytes * 4) / 3));

/** First 4 Crockford characters of an invite code — the only part of the code the server ever sees. */
export const lookupIdSchema = z.string().regex(/^[0-9A-HJKMNP-TV-Z]{4}$/, 'invalid invite');
/** Encrypted couple profile (start date, title) sealed with the CSK. */
const profileCipher = b64(70, 2000);

export const memberRoleSchema = z.enum(['OWNER', 'MEMBER']);

export const createCoupleRequestSchema = z.strictObject({
  /** Client-generated space id, so the key wrap and profile can be bound to it from the start. */
  id: z.uuid(),
  /** The creator's copy of the new CSK (v1), wrapped with their UMK. */
  wrappedCsk: wrappedKeySchema,
  profileCipher: profileCipher.optional(),
});
export type CreateCoupleRequest = z.infer<typeof createCoupleRequestSchema>;

export const createInviteRequestSchema = z.strictObject({
  lookupId: lookupIdSchema,
  kdfSalt: b64Bytes(16),
  /** CSK wrapped with the invite key (derived from the code's secret part). */
  wrappedCsk: wrappedKeySchema,
  /** One-way proof derived from the invite key; stored hashed, required to accept/decline. */
  proof: b64Bytes(32),
});
export type CreateInviteRequest = z.infer<typeof createInviteRequestSchema>;

export const inviteInfoSchema = z.object({
  lookupId: z.string(),
  spaceId: z.uuid(),
  inviterName: z.string(),
  expiresAt: z.iso.datetime(),
  kdfSalt: z.string(),
  wrappedCsk: z.string(),
  cskVersion: z.number().int(),
});
export type InviteInfo = z.infer<typeof inviteInfoSchema>;

export const acceptInviteRequestSchema = z.strictObject({
  proof: b64Bytes(32),
  /** The invitee's own copy of the CSK, wrapped with their UMK. */
  wrappedCsk: wrappedKeySchema,
});
export type AcceptInviteRequest = z.infer<typeof acceptInviteRequestSchema>;

export const declineInviteRequestSchema = z.strictObject({ proof: b64Bytes(32) });
export type DeclineInviteRequest = z.infer<typeof declineInviteRequestSchema>;

export const updateCoupleProfileRequestSchema = z.strictObject({
  cskVersion: z.number().int().min(1),
  profileCipher,
});
export type UpdateCoupleProfileRequest = z.infer<typeof updateCoupleProfileRequestSchema>;

export const LEAVE_CONFIRMATION = 'LEAVE';
export const leaveCoupleRequestSchema = z.strictObject({ confirm: z.literal(LEAVE_CONFIRMATION) });

/** After a partner leaves: move the space to a fresh CSK (shared entries are re-wrapped in M6). */
export const rotateCoupleKeyRequestSchema = z.strictObject({
  fromVersion: z.number().int().min(1),
  wrappedCsk: wrappedKeySchema,
  profileCipher: profileCipher.optional(),
  /** Every shared entry of the space, its DEK re-wrapped with the new CSK (must cover all of them). */
  rewraps: z
    .array(z.object({ entryId: z.uuid(), wrappedDek: wrappedKeySchema }))
    .max(20_000)
    .default([]),
});
export type RotateCoupleKeyRequest = z.infer<typeof rotateCoupleKeyRequestSchema>;

/** Partner-assisted recovery: the CSK sealed to the partner's (new) identity key. */
export const reshareKeyRequestSchema = z.strictObject({
  userId: z.uuid(),
  cskVersion: z.number().int().min(1),
  sealedCsk: b64(100, 600),
});
export type ReshareKeyRequest = z.infer<typeof reshareKeyRequestSchema>;

/** A member stores their own UMK-wrapped copy (after accepting a re-share). */
export const storeMyKeyRequestSchema = z.strictObject({
  cskVersion: z.number().int().min(1),
  wrappedCsk: wrappedKeySchema,
});
export type StoreMyKeyRequest = z.infer<typeof storeMyKeyRequestSchema>;

export const memberAvatarSchema = z.object({
  mediaId: z.uuid(),
  url: z.url(),
  thumbUrl: z.url(),
  wrappedKey: z.string(),
  wrapKeyVersion: z.number().int(),
  keyScope: z.enum(['PERSONAL', 'SHARED']),
  expiresAt: z.iso.datetime(),
});
export type MemberAvatar = z.infer<typeof memberAvatarSchema>;

export const setAvatarRequestSchema = z.strictObject({
  mediaId: z.uuid(),
  /** Avatar DEK wrapped with the user's UMK (always readable by self). */
  wrappedKeyPersonal: wrappedKeySchema,
  /** Optional copy of the same avatar DEK wrapped with the couple CSK (so the partner can decrypt it). */
  wrappedKeyShared: wrappedKeySchema.optional(),
  cskVersion: z.number().int().min(1).optional(),
});
export type SetAvatarRequest = z.infer<typeof setAvatarRequestSchema>;

export const coupleMemberSchema = z.object({
  userId: z.uuid(),
  displayName: z.string(),
  role: memberRoleSchema,
  joinedAt: z.iso.datetime(),
  /** Identity key, used to re-share the CSK after a diary reset. */
  publicKey: z.string().nullable(),
  /** NEEDS_RESHARE: this member reset their diary and needs the partner to hand the key over again. */
  keyStatus: z.enum(['OK', 'NEEDS_RESHARE', 'RESHARED']),
  /** Encrypted portrait for this member (decrypted with CSK for partner, or UMK for self). */
  avatar: memberAvatarSchema.nullable().optional(),
});
export type CoupleMember = z.infer<typeof coupleMemberSchema>;

export const coupleSpaceResponseSchema = z.object({
  space: z.object({
    id: z.uuid(),
    cskVersion: z.number().int(),
    profileCipher: z.string().nullable(),
    /** True after a partner left: the remaining member must rotate the key before inviting again. */
    needsKeyRotation: z.boolean(),
    createdAt: z.iso.datetime(),
  }),
  me: z.object({
    role: memberRoleSchema,
    joinedAt: z.iso.datetime(),
    cskVersion: z.number().int(),
    wrappedCsk: z.string().nullable(),
    /** Present when the partner re-shared the key after this member's diary reset. */
    sealedCsk: z.string().nullable(),
  }),
  members: z.array(coupleMemberSchema),
  invite: z.object({ lookupId: z.string(), expiresAt: z.iso.datetime() }).nullable(),
});
export type CoupleSpaceResponse = z.infer<typeof coupleSpaceResponseSchema>;

/** All shared entries' wrapped DEKs (incl. drafts and deleted), for re-wrapping during key rotation. */
export const coupleEntryKeysResponseSchema = z.object({
  cskVersion: z.number().int(),
  items: z.array(
    z.object({ entryId: z.uuid(), wrappedDek: z.string(), wrapKeyVersion: z.number().int() }),
  ),
});
export type CoupleEntryKeysResponse = z.infer<typeof coupleEntryKeysResponseSchema>;

export const INVITE_TTL_DAYS = 7;
export const MAX_INVITE_ATTEMPTS = 5;
