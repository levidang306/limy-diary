/**
 * Admin API contracts (`/v1/admin`, docs/API.md "Admin API"). A separate realm from users: its own
 * accounts, sessions (HttpOnly cookie) and SPA. Admins only ever see metadata — every response
 * schema here is checked by a contract test for fields that could carry diary content or keys, and
 * the API serialises responses through these schemas, which strips anything not declared.
 */
import { z } from 'zod';

import { emailSchema, PASSWORD_MAX, platformSchema } from './auth.js';
import { CONFIG_KEYS, type ConfigKey } from './config.js';
import { reportReasonSchema, reportStatusSchema, reportTargetTypeSchema } from './reports.js';

export const ADMIN_SESSION_COOKIE = 'limy_admin';
/** Every admin request carries `X-Limy-Client: admin` (CSRF defence: forces a CORS preflight). */
export const ADMIN_CLIENT = 'admin';
export const ADMIN_PASSWORD_MIN = 12;

const datetime = z.iso.datetime();
const id = z.uuid();
const cursorQuery = {
  cursor: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
};
const page = <T extends z.ZodType>(item: T) =>
  z.object({ items: z.array(item), nextCursor: z.string().nullable() });

// ---- Roles -------------------------------------------------------------------------

export const adminRoleSchema = z.enum(['SUPER_ADMIN', 'SUPPORT', 'ANALYST']);
export type AdminRole = z.infer<typeof adminRoleSchema>;

/** Capability matrix (docs/DATABASE.md §3.1). The API enforces it; the SPA uses it to hide what can't be used. */
export const ADMIN_CAPABILITIES = {
  viewUsers: ['SUPER_ADMIN', 'SUPPORT'],
  suspendUsers: ['SUPER_ADMIN', 'SUPPORT'],
  deleteUsers: ['SUPER_ADMIN'],
  viewCouples: ['SUPER_ADMIN', 'SUPPORT'],
  manageReports: ['SUPER_ADMIN', 'SUPPORT'],
  viewStats: ['SUPER_ADMIN', 'SUPPORT', 'ANALYST'],
  manageConfig: ['SUPER_ADMIN'],
  manageAdmins: ['SUPER_ADMIN'],
  viewAuditLog: ['SUPER_ADMIN'],
} as const satisfies Record<string, readonly AdminRole[]>;
export type AdminCapability = keyof typeof ADMIN_CAPABILITIES;

export function adminCan(role: AdminRole, capability: AdminCapability): boolean {
  return (ADMIN_CAPABILITIES[capability] as readonly AdminRole[]).includes(role);
}

// ---- Auth & enrolment -----------------------------------------------------------------

export const totpCodeSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, 'Enter the 6-digit code from your authenticator app');

export const adminLoginRequestSchema = z.strictObject({
  email: emailSchema,
  password: z.string().min(1).max(PASSWORD_MAX),
  totp: totpCodeSchema,
});
export type AdminLoginRequest = z.input<typeof adminLoginRequestSchema>;

export const adminMeSchema = z.object({
  id,
  email: z.string(),
  displayName: z.string(),
  role: adminRoleSchema,
  lastLoginAt: datetime.nullable(),
  /** When this session ends at the latest (idle timeout can end it earlier). */
  sessionExpiresAt: datetime,
});
export type AdminMe = z.infer<typeof adminMeSchema>;

export const adminEnrollTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{32,64}$/);

export const adminEnrollStartRequestSchema = z.strictObject({ token: adminEnrollTokenSchema });
/** Shown to the person enrolling (their own authenticator secret) — never to other admins. */
export const adminEnrollStartResponseSchema = z.object({
  email: z.string(),
  displayName: z.string(),
  otpauthUri: z.string(),
  secret: z.string(),
});
export type AdminEnrollStartResponse = z.infer<typeof adminEnrollStartResponseSchema>;

export const adminEnrollFinishRequestSchema = z.strictObject({
  token: adminEnrollTokenSchema,
  password: z
    .string()
    .min(ADMIN_PASSWORD_MIN, `Use at least ${ADMIN_PASSWORD_MIN} characters`)
    .max(PASSWORD_MAX),
  totp: totpCodeSchema,
});
export type AdminEnrollFinishRequest = z.input<typeof adminEnrollFinishRequestSchema>;

// ---- Users ---------------------------------------------------------------------------

export const userStatusSchema = z.enum(['ACTIVE', 'SUSPENDED', 'PENDING_DELETION', 'DELETED']);
export type UserStatus = z.infer<typeof userStatusSchema>;

export const adminUserListQuerySchema = z.object({
  /** Email (substring) or exact user id. */
  q: z.string().trim().max(254).optional(),
  status: userStatusSchema.optional(),
  ...cursorQuery,
});
export type AdminUserListQuery = z.input<typeof adminUserListQuerySchema>;

export const adminUserSummarySchema = z.object({
  id,
  email: z.string(),
  displayName: z.string(),
  status: userStatusSchema,
  emailVerified: z.boolean(),
  createdAt: datetime,
  /** Latest use of any session (updated when the app refreshes its token, ~every 15 min of use). */
  lastActiveAt: datetime.nullable(),
});
export type AdminUserSummary = z.infer<typeof adminUserSummarySchema>;
export const adminUserListResponseSchema = page(adminUserSummarySchema);
export type AdminUserListResponse = z.infer<typeof adminUserListResponseSchema>;

export const adminUserDetailSchema = adminUserSummarySchema.extend({
  locale: z.string(),
  timezone: z.string(),
  signInMethods: z.array(z.enum(['PASSWORD', 'GOOGLE'])),
  diaryKeysSetUp: z.boolean(),
  devices: z.array(z.object({ platform: platformSchema, lastUsedAt: datetime })),
  entries: z.object({
    personal: z.number().int(),
    shared: z.number().int(),
    drafts: z.number().int(),
    recentlyDeleted: z.number().int(),
  }),
  storage: z.object({ bytes: z.number(), photos: z.number().int(), quotaBytes: z.number() }),
  couple: z
    .object({
      id,
      status: z.enum(['ACTIVE', 'ARCHIVED']),
      joinedAt: datetime,
      partner: z.object({ id, email: z.string(), displayName: z.string() }).nullable(),
    })
    .nullable(),
  reportsFiled: z.number().int(),
  reportsAbout: z.number().int(),
  deletionRequestedAt: datetime.nullable(),
  /** When the purge job removes the account. */
  deletionDueAt: datetime.nullable(),
  history: z.array(
    z.object({
      action: z.string(),
      adminEmail: z.string(),
      reason: z.string().nullable(),
      at: datetime,
    }),
  ),
});
export type AdminUserDetail = z.infer<typeof adminUserDetailSchema>;

export const adminReasonRequestSchema = z.strictObject({
  reason: z.string().trim().min(3, 'Please give a short reason').max(500),
});
export type AdminReasonRequest = z.input<typeof adminReasonRequestSchema>;

// ---- Couples -------------------------------------------------------------------------

export const adminCoupleListQuerySchema = z.object({
  status: z.enum(['ACTIVE', 'ARCHIVED']).optional(),
  ...cursorQuery,
});
export type AdminCoupleListQuery = z.input<typeof adminCoupleListQuerySchema>;

export const adminCoupleSummarySchema = z.object({
  id,
  status: z.enum(['ACTIVE', 'ARCHIVED']),
  createdAt: datetime,
  archivedAt: datetime.nullable(),
  members: z.array(
    z.object({
      userId: id,
      email: z.string(),
      displayName: z.string(),
      role: z.enum(['OWNER', 'MEMBER']),
      joinedAt: datetime,
      leftAt: datetime.nullable(),
    }),
  ),
  sharedEntries: z.number().int(),
});
export type AdminCoupleSummary = z.infer<typeof adminCoupleSummarySchema>;
export const adminCoupleListResponseSchema = page(adminCoupleSummarySchema);
export type AdminCoupleListResponse = z.infer<typeof adminCoupleListResponseSchema>;

export const adminCoupleDetailSchema = adminCoupleSummarySchema.extend({
  /** A member left and the remaining one hasn't renewed the couple key yet. */
  needsKeyRotation: z.boolean(),
  keyVersion: z.number().int(),
  pendingInvites: z.number().int(),
  sharedPhotos: z.number().int(),
  lastSharedAt: datetime.nullable(),
});
export type AdminCoupleDetail = z.infer<typeof adminCoupleDetailSchema>;

// ---- Reports -------------------------------------------------------------------------

export const adminReportListQuerySchema = z.object({
  status: reportStatusSchema.optional(),
  ...cursorQuery,
});
export type AdminReportListQuery = z.input<typeof adminReportListQuerySchema>;

const personRef = z.object({ id, email: z.string(), displayName: z.string() });

export const adminReportSchema = z.object({
  id,
  reporter: personRef,
  targetType: reportTargetTypeSchema,
  target: personRef.nullable(),
  reason: reportReasonSchema,
  /** Written by the reporter, who was told it is sent unencrypted to the Limy team. */
  details: z.string(),
  status: reportStatusSchema,
  adminNote: z.string().nullable(),
  handledBy: z.object({ id, email: z.string() }).nullable(),
  createdAt: datetime,
  resolvedAt: datetime.nullable(),
});
export type AdminReport = z.infer<typeof adminReportSchema>;
export const adminReportListResponseSchema = page(adminReportSchema).extend({
  counts: z.record(reportStatusSchema, z.number().int()),
});
export type AdminReportListResponse = z.infer<typeof adminReportListResponseSchema>;

export const adminReportUpdateSchema = z.strictObject({
  status: reportStatusSchema,
  note: z.string().trim().max(1000).optional(),
});
export type AdminReportUpdate = z.input<typeof adminReportUpdateSchema>;

// ---- Stats -----------------------------------------------------------------------------

const series = z.array(z.number());

export const adminOverviewSchema = z.object({
  generatedAt: datetime,
  users: z.object({
    total: z.number().int(),
    active: z.number().int(),
    suspended: z.number().int(),
    pendingDeletion: z.number().int(),
    verified: z.number().int(),
    withDiaryKeys: z.number().int(),
  }),
  /** Distinct people who used the app in the last 1 / 7 / 30 days. */
  activeUsers: z.object({ day: z.number().int(), week: z.number().int(), month: z.number().int() }),
  couples: z.object({ active: z.number().int(), total: z.number().int() }),
  entries: z.object({
    personal: z.number().int(),
    shared: z.number().int(),
    last30Days: z.number().int(),
  }),
  storage: z.object({ bytes: z.number(), photos: z.number().int() }),
  /** One value per UTC day, oldest first, aligned with `days`. */
  daily: z.object({
    days: z.array(z.iso.date()),
    signups: series,
    personalEntries: series,
    sharedEntries: series,
    couplesFormed: series,
  }),
});
export type AdminOverview = z.infer<typeof adminOverviewSchema>;

export const adminStorageSchema = z.object({
  totalBytes: z.number(),
  photos: z.number().int(),
  /** Reserved by uploads that haven't finished yet. */
  pendingBytes: z.number(),
  quotaBytes: z.number(),
  daily: z.object({ days: z.array(z.iso.date()), bytes: series }),
  /** People per share of their quota used. */
  distribution: z.array(z.object({ label: z.string(), users: z.number().int() })),
  /** Largest accounts. Null for roles that only see aggregates. */
  topUsers: z
    .array(z.object({ id, email: z.string(), bytes: z.number(), photos: z.number().int() }))
    .nullable(),
});
export type AdminStorage = z.infer<typeof adminStorageSchema>;

const check = z.object({
  status: z.enum(['ok', 'down']),
  latencyMs: z.number().nullable(),
});

export const adminSystemSchema = z.object({
  version: z.string(),
  commit: z.string().nullable(),
  node: z.string(),
  environment: z.string(),
  startedAt: datetime,
  uptimeSeconds: z.number(),
  database: check.extend({ sizeBytes: z.number().nullable() }),
  objectStorage: check,
  memory: z.object({ rssBytes: z.number(), heapUsedBytes: z.number() }),
  /** Since the API process started. */
  requests: z.object({ total: z.number().int(), serverErrors: z.number().int() }),
});
export type AdminSystem = z.infer<typeof adminSystemSchema>;

// ---- Config ----------------------------------------------------------------------------

const configValueSchema = z.union([z.boolean(), z.number(), z.string(), z.null()]);

export const adminConfigItemSchema = z.object({
  key: z.enum(CONFIG_KEYS as [ConfigKey, ...ConfigKey[]]),
  kind: z.enum(['boolean', 'bytes', 'text']),
  description: z.string(),
  value: configValueSchema,
  defaultValue: configValueSchema,
  /** What `null` means for this key right now (e.g. the env quota). */
  effectiveValue: configValueSchema,
  updatedAt: datetime.nullable(),
  updatedBy: z.string().nullable(),
});
export type AdminConfigItem = z.infer<typeof adminConfigItemSchema>;
export const adminConfigListSchema = z.object({ items: z.array(adminConfigItemSchema) });
export type AdminConfigList = z.infer<typeof adminConfigListSchema>;

export const adminConfigUpdateSchema = z.strictObject({ value: configValueSchema });
export type AdminConfigUpdate = z.input<typeof adminConfigUpdateSchema>;

// ---- Audit log ---------------------------------------------------------------------------

export const adminAuditQuerySchema = z.object({
  adminId: id.optional(),
  action: z.string().max(64).optional(),
  targetId: z.string().max(64).optional(),
  ...cursorQuery,
});
export type AdminAuditQuery = z.input<typeof adminAuditQuerySchema>;

export const adminAuditEntrySchema = z.object({
  id: z.string(),
  admin: z.object({ id, email: z.string() }),
  action: z.string(),
  targetType: z.string().nullable(),
  targetId: z.string().nullable(),
  metadata: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])),
  createdAt: datetime,
});
export type AdminAuditEntry = z.infer<typeof adminAuditEntrySchema>;
export const adminAuditListSchema = page(adminAuditEntrySchema);
export type AdminAuditList = z.infer<typeof adminAuditListSchema>;

// ---- Admin accounts ---------------------------------------------------------------------

export const adminAccountSchema = z.object({
  id,
  email: z.string(),
  displayName: z.string(),
  role: adminRoleSchema,
  /** INVITED until they finish enrolment (password + authenticator). */
  status: z.enum(['INVITED', 'ACTIVE', 'DISABLED']),
  lastLoginAt: datetime.nullable(),
  createdAt: datetime,
});
export type AdminAccount = z.infer<typeof adminAccountSchema>;
export const adminAccountListSchema = z.object({ items: z.array(adminAccountSchema) });
export type AdminAccountList = z.infer<typeof adminAccountListSchema>;

export const adminCreateRequestSchema = z.strictObject({
  email: emailSchema,
  displayName: z.string().trim().min(1).max(50),
  role: adminRoleSchema,
});
export type AdminCreateRequest = z.input<typeof adminCreateRequestSchema>;

export const adminUpdateRequestSchema = z
  .strictObject({ role: adminRoleSchema.optional(), disabled: z.boolean().optional() })
  .refine((b) => b.role !== undefined || b.disabled !== undefined, 'Nothing to change');
export type AdminUpdateRequest = z.input<typeof adminUpdateRequestSchema>;

/** The enrolment link is shown once to the admin who created/reset the account. */
export const adminEnrollLinkSchema = z.object({
  admin: adminAccountSchema,
  enrollUrl: z.string(),
  expiresAt: datetime,
});
export type AdminEnrollLink = z.infer<typeof adminEnrollLinkSchema>;

/** Every schema that carries data about users, couples or the system (checked for forbidden fields). */
export const ADMIN_DATA_SCHEMAS = {
  adminMeSchema,
  adminUserListResponseSchema,
  adminUserDetailSchema,
  adminCoupleListResponseSchema,
  adminCoupleDetailSchema,
  adminReportListResponseSchema,
  adminReportSchema,
  adminOverviewSchema,
  adminStorageSchema,
  adminSystemSchema,
  adminConfigListSchema,
  adminAuditListSchema,
  adminAccountListSchema,
  adminEnrollLinkSchema,
} as const;

/**
 * Field names that would mean content or key material is leaving the server through the admin API
 * (case-insensitive substring match). Report `details` is the one deliberate plaintext field.
 */
export const ADMIN_FORBIDDEN_FIELD_PATTERN =
  /cipher|wrapped|sealed|kdf|nonce|salt|verifier|publickey|privatekey|passwordhash|totp|secret|token|objectkey|thumbkey|body|mood|title|comment/i;
