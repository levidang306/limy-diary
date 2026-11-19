import { z } from 'zod';

const csv = z
  .string()
  .default('')
  .transform((s) =>
    s
      .split(',')
      .map((o) => o.trim())
      .filter(Boolean),
  );

const bool = (fallback: boolean) =>
  z
    .enum(['true', 'false', '1', '0'])
    .optional()
    .transform((v) => (v === undefined ? fallback : v === 'true' || v === '1'));

/** All runtime configuration. Validated once at boot; the API refuses to start on invalid config. */
export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  CORS_ORIGINS: csv.pipe(z.array(z.url())),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  GIT_COMMIT: z.string().optional(),
  /** Express `trust proxy` setting: 'false', 'true', a hop count, or a comma-separated list of CIDRs. */
  TRUST_PROXY: z.string().default('false'),

  /** Public URL of the user web app; used to build links in emails. */
  APP_URL: z.url().default('http://localhost:8081'),

  /** Ed25519 private key (PKCS#8 PEM, `\n` escaped allowed). Optional in development: an ephemeral key is generated. */
  JWT_PRIVATE_KEY: z.string().optional(),
  JWT_KEY_ID: z.string().min(1).default('dev'),
  ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().min(60).max(3600).default(900),
  SESSION_IDLE_DAYS: z.coerce.number().int().min(1).max(365).default(60),

  /** Google OAuth client IDs (web, iOS, Android) accepted as ID-token audiences. Empty = Google sign-in disabled. */
  GOOGLE_CLIENT_IDS: csv,

  /** SMTP (Mailpit locally; Resend/SES SMTP in production). */
  SMTP_HOST: z.string().default('localhost'),
  SMTP_PORT: z.coerce.number().int().default(1025),
  SMTP_SECURE: bool(false),
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  EMAIL_FROM: z.string().default('Limy <hello@limy.app>'),

  /** S3-compatible object storage (Cloudflare R2 in production, SeaweedFS locally). */
  S3_ENDPOINT: z.url().default('http://localhost:8333'),
  /** Endpoint apps use for presigned URLs, if different from S3_ENDPOINT (e.g. a custom domain). */
  S3_PUBLIC_ENDPOINT: z.url().optional(),
  S3_REGION: z.string().default('auto'),
  S3_BUCKET: z.string().min(3).default('limy-media'),
  S3_ACCESS_KEY_ID: z.string().default('limy_dev_access_key'),
  S3_SECRET_ACCESS_KEY: z.string().default('limy_dev_secret_key'),
  S3_FORCE_PATH_STYLE: bool(true),
  /** Development only: create the bucket and its CORS rules (CORS_ORIGINS) on boot. */
  S3_SETUP_BUCKET: bool(false),
  /** Per-user storage quota for encrypted photos (bytes). */
  STORAGE_QUOTA_BYTES: z.coerce
    .number()
    .int()
    .positive()
    .default(2 * 1024 * 1024 * 1024),

  /** Optional Expo access token (enhanced push security). */
  EXPO_ACCESS_TOKEN: z.string().optional(),

  /** Public URL of the admin dashboard; used to build enrolment links. */
  ADMIN_URL: z.url().default('http://localhost:5173'),
  /**
   * 32-byte key (base64) sealing admin TOTP secrets and keying audit-log IP hashes. Required in
   * production; development falls back to a fixed, publicly known key.
   */
  ADMIN_TOTP_ENC_KEY: z
    .string()
    .optional()
    .refine(
      (v) => v === undefined || Buffer.from(v, 'base64').length === 32,
      'must be 32 bytes, base64',
    ),
  /** Admin sessions end after this much inactivity, and at the latest after ADMIN_SESSION_MAX_HOURS. */
  ADMIN_SESSION_IDLE_MINUTES: z.coerce.number().int().min(5).max(240).default(30),
  ADMIN_SESSION_MAX_HOURS: z.coerce.number().int().min(1).max(24).default(12),

  /** Grace period before an admin-scheduled account deletion is purged (self-service deletion is immediate). */
  DELETION_GRACE_DAYS: z.coerce.number().int().min(0).max(90).default(7),

  /** Reject passwords found in public breaches (HIBP k-anonymity range API; fails open). */
  PASSWORD_BREACH_CHECK: bool(true),
});

export type Env = z.infer<typeof envSchema>;

export const ENV = Symbol('ENV');

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    // Print only variable names and messages — never values (they may be secrets).
    const issues = parsed.error.issues
      .map((i) => `  - ${i.path.join('.')}: ${i.message}`)
      .join('\n');
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }
  const env = parsed.data;
  const problems: string[] = [];
  if (env.NODE_ENV === 'production') {
    if (env.CORS_ORIGINS.length === 0) problems.push('CORS_ORIGINS: required in production');
    if (!env.JWT_PRIVATE_KEY) problems.push('JWT_PRIVATE_KEY: required in production');
    if (!env.APP_URL.startsWith('https://')) problems.push('APP_URL: must be https in production');
    if (env.S3_ACCESS_KEY_ID === 'limy_dev_access_key')
      problems.push('S3_ACCESS_KEY_ID: set real credentials in production');
    if (!env.ADMIN_TOTP_ENC_KEY) problems.push('ADMIN_TOTP_ENC_KEY: required in production');
    if (!env.ADMIN_URL.startsWith('https://'))
      problems.push('ADMIN_URL: must be https in production');
    if (env.S3_SETUP_BUCKET)
      problems.push('S3_SETUP_BUCKET: configure the production bucket out of band');
  }
  if (problems.length) {
    throw new Error(
      `Invalid environment configuration:\n${problems.map((p) => `  - ${p}`).join('\n')}`,
    );
  }
  return env;
}

/** Parse TRUST_PROXY into the value Express expects. */
export function trustProxySetting(value: string): boolean | number | string {
  if (value === 'true') return true;
  if (value === 'false' || value === '') return false;
  if (/^\d+$/.test(value)) return Number(value);
  return value;
}
