/**
 * Authentication & account contracts (docs/API.md "Auth" and "Me").
 * Auth is deliberately decoupled from diary encryption: no key material ever passes through here.
 */
import { z } from 'zod';

export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;

export const platformSchema = z.enum(['IOS', 'ANDROID', 'WEB']);
export type Platform = z.infer<typeof platformSchema>;

/** Identifies the device a session belongs to (shown in the "devices" list). */
export const deviceSchema = z.object({
  platform: platformSchema,
  name: z.string().trim().min(1).max(100).optional(),
});
export type Device = z.infer<typeof deviceSchema>;

/** Trim and lowercase *before* validating, so " Minh@Example.com " from autofill is accepted. */
export const emailSchema = z.string().trim().toLowerCase().pipe(z.email().max(254));

export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN, `Password must be at least ${PASSWORD_MIN} characters`)
  .max(PASSWORD_MAX);

export const displayNameSchema = z.string().trim().min(1, 'Please enter a name').max(50);

/** App languages (emails and notifications follow the account's language). */
export const localeSchema = z.enum(['en', 'vi']);
export type AppLocale = z.infer<typeof localeSchema>;

export const signupRequestSchema = z.strictObject({
  email: emailSchema,
  password: passwordSchema,
  displayName: displayNameSchema,
  device: deviceSchema,
  /** The language the app was in when signing up. */
  locale: localeSchema.optional(),
});
export type SignupRequest = z.input<typeof signupRequestSchema>;

export const loginRequestSchema = z.strictObject({
  email: emailSchema,
  // No length rule on login: never tell an attacker anything about the password policy here.
  password: z.string().min(1).max(PASSWORD_MAX),
  device: deviceSchema,
});
export type LoginRequest = z.input<typeof loginRequestSchema>;

export const googleLoginRequestSchema = z.strictObject({
  idToken: z.string().min(20).max(4096),
  device: deviceSchema,
  /** Used only when Google sign-in creates a new account. */
  locale: localeSchema.optional(),
});
export type GoogleLoginRequest = z.input<typeof googleLoginRequestSchema>;

/** Native clients send their refresh token in the body; web relies on the HttpOnly cookie. */
export const refreshRequestSchema = z.strictObject({
  refreshToken: z.string().min(20).max(200).optional(),
});
export type RefreshRequest = z.input<typeof refreshRequestSchema>;

export const tokenRequestSchema = z.strictObject({ token: z.string().min(20).max(200) });
export type TokenRequest = z.input<typeof tokenRequestSchema>;

export const forgotPasswordRequestSchema = z.strictObject({ email: emailSchema });
export type ForgotPasswordRequest = z.input<typeof forgotPasswordRequestSchema>;

export const resetPasswordRequestSchema = z.strictObject({
  token: z.string().min(20).max(200),
  newPassword: passwordSchema,
});
export type ResetPasswordRequest = z.input<typeof resetPasswordRequestSchema>;

export const changePasswordRequestSchema = z.strictObject({
  currentPassword: z.string().min(1).max(PASSWORD_MAX),
  newPassword: passwordSchema,
});
export type ChangePasswordRequest = z.input<typeof changePasswordRequestSchema>;

export const updateMeRequestSchema = z
  .strictObject({
    displayName: displayNameSchema.optional(),
    locale: localeSchema.optional(),
    timezone: z.string().min(1).max(64).optional(),
  })
  .refine((v) => Object.keys(v).length > 0, 'Nothing to update');
export type UpdateMeRequest = z.input<typeof updateMeRequestSchema>;

export const authProviderSchema = z.enum(['PASSWORD', 'GOOGLE', 'FACEBOOK', 'GITHUB']);
export type AuthProvider = z.infer<typeof authProviderSchema>;

export const ssoProviderIdSchema = z.enum(['google', 'facebook', 'github']);
export type SsoProviderId = z.infer<typeof ssoProviderIdSchema>;

export const ssoProviderInfoSchema = z.object({
  id: ssoProviderIdSchema,
  name: z.string(),
  configured: z.boolean(),
});
export type SsoProviderInfo = z.infer<typeof ssoProviderInfoSchema>;

export const ssoProvidersResponseSchema = z.object({
  providers: z.array(ssoProviderInfoSchema),
  callbackPath: z.string(),
});
export type SsoProvidersResponse = z.infer<typeof ssoProvidersResponseSchema>;

export const ssoAuthUrlResponseSchema = z.object({
  provider: ssoProviderIdSchema,
  configured: z.boolean(),
  url: z.string().optional(),
  missingSecrets: z.array(z.string()).optional(),
  callbackPath: z.string().optional(),
});
export type SsoAuthUrlResponse = z.infer<typeof ssoAuthUrlResponseSchema>;

export const userSchema = z.object({
  id: z.uuid(),
  email: z.string(),
  emailVerified: z.boolean(),
  displayName: z.string(),
  locale: z.string(),
  timezone: z.string(),
  hasPassword: z.boolean(),
  authProviders: z.array(authProviderSchema),
  /** True once the diary passphrase & recovery code have been set up (M2). */
  keysInitialized: z.boolean(),
  createdAt: z.iso.datetime(),
});
export type User = z.infer<typeof userSchema>;

export const authResponseSchema = z.object({
  accessToken: z.string(),
  /** Seconds until the access token expires. */
  expiresIn: z.number().int().positive(),
  /** Only returned to native clients. Web receives it as an HttpOnly cookie instead. */
  refreshToken: z.string().optional(),
  user: userSchema,
});
export type AuthResponse = z.infer<typeof authResponseSchema>;

export const sessionSchema = z.object({
  id: z.uuid(),
  platform: platformSchema,
  deviceName: z.string().nullable(),
  createdAt: z.iso.datetime(),
  lastUsedAt: z.iso.datetime(),
  current: z.boolean(),
});
export type Session = z.infer<typeof sessionSchema>;

export const sessionListResponseSchema = z.object({ items: z.array(sessionSchema) });
export type SessionListResponse = z.infer<typeof sessionListResponseSchema>;

/** Header every browser call to /auth/refresh and /auth/logout must carry (forces a CORS preflight). */
export const CLIENT_HEADER = 'X-Limy-Client';
export const REFRESH_COOKIE = 'limy_rt';

/**
 * `DELETE /me` — delete the account now. People with a password confirm it here (that is the
 * re-authentication); Google-only accounts must have signed in within the last 10 minutes.
 */
export const deleteAccountRequestSchema = z.strictObject({
  password: z.string().min(1).max(PASSWORD_MAX).optional(),
});
export type DeleteAccountRequest = z.input<typeof deleteAccountRequestSchema>;
