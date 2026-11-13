/**
 * E2EE key blobs (docs/ENCRYPTION.md §5–6). The server stores these opaque values and never
 * interprets them; everything here is ciphertext, public material, or a verifier token.
 */
import { z } from 'zod';

/** base64url (no padding) of exactly `bytes` bytes. */
const b64Bytes = (bytes: number) =>
  z
    .string()
    .regex(/^[A-Za-z0-9_-]+$/, 'must be base64url')
    .length(Math.ceil((bytes * 4) / 3), `must encode ${bytes} bytes`);

/** Sealed 32-byte key: suite(1) + nonce(24) + key(32) + tag(16) = 73 bytes. */
export const wrappedKeySchema = b64Bytes(73);
export const publicKeySchema = b64Bytes(32);
export const verifierSchema = b64Bytes(32);

export const kdfParamsSchema = z.strictObject({
  salt: b64Bytes(16),
  opsLimit: z.number().int().min(1).max(10),
  /** 8 MiB … 1 GiB */
  memLimit: z
    .number()
    .int()
    .min(8 * 1024 * 1024)
    .max(1024 * 1024 * 1024),
});
export type KdfParamsDto = z.infer<typeof kdfParamsSchema>;

export const putKeysRequestSchema = z.strictObject({
  suite: z.literal(1),
  umkVersion: z.literal(1),
  kdf: kdfParamsSchema,
  umkWrappedByPass: wrappedKeySchema,
  umkWrappedByRecovery: wrappedKeySchema,
  publicKey: publicKeySchema,
  privateKeyWrapped: wrappedKeySchema,
  umkVerifier: verifierSchema,
});
export type PutKeysRequest = z.infer<typeof putKeysRequestSchema>;

export const keysResponseSchema = z.object({
  suite: z.number().int(),
  umkVersion: z.number().int(),
  kdf: kdfParamsSchema,
  umkWrappedByPass: z.string(),
  umkWrappedByRecovery: z.string(),
  publicKey: z.string(),
  privateKeyWrapped: z.string(),
  updatedAt: z.iso.datetime(),
});
export type KeysResponse = z.infer<typeof keysResponseSchema>;

/** Changes must prove knowledge of the UMK via its verifier (a stolen session alone can't overwrite keys). */
export const changePassphraseRequestSchema = z.strictObject({
  umkVerifier: verifierSchema,
  kdf: kdfParamsSchema,
  umkWrappedByPass: wrappedKeySchema,
});
export type ChangePassphraseRequest = z.infer<typeof changePassphraseRequestSchema>;

export const changeRecoveryRequestSchema = z.strictObject({
  umkVerifier: verifierSchema,
  umkWrappedByRecovery: wrappedKeySchema,
});
export type ChangeRecoveryRequest = z.infer<typeof changeRecoveryRequestSchema>;

export const RESET_DIARY_CONFIRMATION = 'RESET MY DIARY';

/** Last resort when passphrase AND recovery code are lost: deletes keys (and, later, all encrypted content). */
export const resetKeysRequestSchema = z.strictObject({
  confirm: z.literal(RESET_DIARY_CONFIRMATION),
});
export type ResetKeysRequest = z.infer<typeof resetKeysRequestSchema>;
