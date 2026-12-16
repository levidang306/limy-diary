/**
 * Shared API contracts (Zod). Source of truth for request/response shapes used by
 * the API (validation) and clients (typing + runtime parsing).
 */
import { z } from 'zod';

export const API_VERSION = 'v1' as const;

// ---- Health ---------------------------------------------------------------

export const healthStatusSchema = z.enum(['ok', 'degraded', 'down']);

export const liveResponseSchema = z.object({
  status: z.literal('ok'),
});
export type LiveResponse = z.infer<typeof liveResponseSchema>;

export const readyResponseSchema = z.object({
  status: healthStatusSchema,
  checks: z.record(
    z.string(),
    z.object({
      status: healthStatusSchema,
      latencyMs: z.number().optional(),
      error: z.string().optional(),
    }),
  ),
});
export type ReadyResponse = z.infer<typeof readyResponseSchema>;

export const versionResponseSchema = z.object({
  name: z.literal('limy-api'),
  version: z.string(),
  commit: z.string().nullable(),
  node: z.string(),
});
export type VersionResponse = z.infer<typeof versionResponseSchema>;

// ---- Errors ---------------------------------------------------------------

export const errorResponseSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    requestId: z.string().optional(),
    details: z.unknown().optional(),
  }),
});
export type ErrorResponse = z.infer<typeof errorResponseSchema>;

// ---- Shared primitives ----------------------------------------------------

/** base64url without padding — used for all ciphertext, nonces, salts and wrapped keys. */
export const base64url = z.string().regex(/^[A-Za-z0-9_-]*$/, 'must be base64url without padding');

export const uuid = z.uuid();

/** Calendar date YYYY-MM-DD (entry `occurredOn`). */
export const isoDate = z.iso.date();
export * from './auth.js';
export * from './keys.js';
export * from './entries.js';
export * from './media.js';
export * from './couples.js';
export * from './push.js';
export * from './timeline.js';
export * from './config.js';
export * from './reports.js';
export * from './admin.js';
export * from './prompts.js';
export * from './resurface.js';
export * from './rituals.js';
export * from './widgets.js';
export * from './dating.js';
export * from './billing.js';
