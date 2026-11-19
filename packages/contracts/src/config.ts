/**
 * Runtime configuration managed from the admin dashboard (docs/API.md "Config"), and the small
 * public subset apps read at start-up. Values are validated against these schemas on write.
 */
import { z } from 'zod';

export const MIN_QUOTA_BYTES = 100 * 1024 * 1024;
export const MAX_QUOTA_BYTES = 1024 * 1024 * 1024 * 1024;

/**
 * Known keys. `null` as a default means "the server's environment default" (e.g. STORAGE_QUOTA_BYTES).
 * Unknown keys are rejected: a typo can't silently create a flag nothing reads.
 */
export const CONFIG_DEFINITIONS = {
  'signups.enabled': {
    kind: 'boolean',
    schema: z.boolean(),
    default: true,
    description: 'New people can create accounts. Turn off to pause sign-ups (closed beta).',
  },
  'storage.quotaBytes': {
    kind: 'bytes',
    schema: z.number().int().min(MIN_QUOTA_BYTES).max(MAX_QUOTA_BYTES).nullable(),
    default: null,
    description: 'Photo storage per person. Empty uses the server default (STORAGE_QUOTA_BYTES).',
  },
  'app.maintenanceMessage': {
    kind: 'text',
    schema: z.string().trim().max(280),
    default: '',
    description: 'A short notice shown at the top of the apps. Empty hides it.',
  },
  'features.memoryFilms': {
    kind: 'boolean',
    schema: z.boolean(),
    default: true,
    description: 'Show "Make a memory film" in the apps (web only for now).',
  },
} as const;

export type ConfigKey = keyof typeof CONFIG_DEFINITIONS;
export type ConfigValue<K extends ConfigKey> = z.infer<(typeof CONFIG_DEFINITIONS)[K]['schema']>;
export const CONFIG_KEYS = Object.keys(CONFIG_DEFINITIONS) as ConfigKey[];
export const configKeySchema = z.enum(CONFIG_KEYS as [ConfigKey, ...ConfigKey[]]);

/** `GET /config` — public, no auth: what an app needs before anyone signs in. */
export const publicConfigSchema = z.object({
  signupsOpen: z.boolean(),
  maintenanceMessage: z.string().nullable(),
  features: z.object({ memoryFilms: z.boolean() }),
});
export type PublicConfig = z.infer<typeof publicConfigSchema>;
