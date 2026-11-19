import type { AuthResponse, Device, User as UserDto } from '@limy/contracts';
import { Inject, Injectable } from '@nestjs/common';

import { AppConfigService } from '../app-config/app-config.service.js';
import { ENV, type Env } from '../config/env.js';
import { Errors } from '../common/errors.js';
import { randomToken, sha256 } from '../common/secure-random.js';
import type { TokenType, User } from '../generated/prisma/client.js';
import { MailService } from '../mail/mail.service.js';
import { mailLang, resetPasswordMail, verifyEmailMail } from '../mail/templates.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { GoogleVerifier } from './google-verifier.js';
import { LoginLimiter } from './login-limiter.js';
import { hashPassword, isBreachedPassword, verifyPassword } from './passwords.js';
import { SessionService } from './session.service.js';
import { TokenService } from './token.service.js';

const VERIFY_TTL_MS = 24 * 60 * 60 * 1000;
const RESET_TTL_MS = 30 * 60 * 1000;

/** What the controller needs to build the HTTP response (cookie vs. body for the refresh token). */
export interface AuthResult {
  body: Omit<AuthResponse, 'refreshToken'>;
  refreshToken: string;
}

/** Relations every user DTO needs. Use this include wherever a user is loaded for a response. */
export const USER_INCLUDE = {
  oauthAccounts: { select: { provider: true } },
  keys: { select: { userId: true } },
} as const;

type UserWithProviders = User & {
  oauthAccounts: { provider: 'GOOGLE' }[];
  keys: { userId: string } | null;
};

export function toUserDto(user: UserWithProviders): UserDto {
  return {
    id: user.id,
    email: user.email,
    emailVerified: user.emailVerifiedAt !== null,
    displayName: user.displayName,
    locale: user.locale,
    timezone: user.timezone,
    hasPassword: user.passwordHash !== null,
    authProviders: [
      ...(user.passwordHash ? (['PASSWORD'] as const) : []),
      ...user.oauthAccounts.map((a) => a.provider),
    ],
    keysInitialized: user.keys !== null,
    createdAt: user.createdAt.toISOString(),
  };
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionService,
    private readonly tokens: TokenService,
    private readonly mail: MailService,
    private readonly google: GoogleVerifier,
    private readonly limiter: LoginLimiter,
    private readonly config: AppConfigService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  // ---- Sign up / sign in ---------------------------------------------------

  async signup(input: {
    email: string;
    password: string;
    displayName: string;
    device: Device;
    locale?: 'en' | 'vi';
  }): Promise<AuthResult> {
    if (!(await this.config.get('signups.enabled'))) throw Errors.signupsClosed();
    await this.assertPasswordAllowed(input.password);
    const existing = await this.prisma.user.findUnique({
      where: { email: input.email },
      select: { id: true },
    });
    if (existing) throw Errors.emailTaken();

    const user = await this.prisma.user.create({
      data: {
        email: input.email,
        displayName: input.displayName,
        ...(input.locale ? { locale: input.locale } : {}),
        passwordHash: await hashPassword(input.password),
      },
      include: USER_INCLUDE,
    });
    await this.sendVerification(user);
    return this.startSession(user, input.device);
  }

  async login(input: { email: string; password: string; device: Device }): Promise<AuthResult> {
    const key = input.email;
    if (this.limiter.isLocked(key)) throw Errors.tooManyAttempts();

    const user = await this.prisma.user.findUnique({
      where: { email: input.email },
      include: USER_INCLUDE,
    });
    // Always run a hash verification so response time doesn't reveal whether the account exists.
    const ok = await verifyPassword(user?.passwordHash ?? null, input.password);
    if (!user || !ok || user.status === 'DELETED' || user.status === 'PENDING_DELETION') {
      this.limiter.recordFailure(key);
      throw Errors.invalidCredentials();
    }
    if (user.status === 'SUSPENDED') throw Errors.suspended();
    this.limiter.reset(key);
    return this.startSession(user, input.device);
  }

  /**
   * Google sign-in. Links to an existing account with the same email only when safe:
   * - existing account verified → link.
   * - existing account NOT verified → the Google-verified owner takes it over: any password set by
   *   whoever registered the address is removed and their sessions revoked (pre-hijacking defence).
   */
  async loginWithGoogle(input: {
    idToken: string;
    device: Device;
    locale?: 'en' | 'vi';
  }): Promise<AuthResult> {
    if (!this.google.enabled) throw Errors.googleDisabled();
    const identity = await this.google.verify(input.idToken);
    if (!identity || !identity.emailVerified) throw Errors.invalidGoogleToken();

    const include = USER_INCLUDE;
    const linked = await this.prisma.oAuthAccount.findUnique({
      where: {
        provider_providerAccountId: { provider: 'GOOGLE', providerAccountId: identity.sub },
      },
      include: { user: { include } },
    });
    if (linked) return this.startActiveSession(linked.user, input.device);

    const existing = await this.prisma.user.findUnique({ where: { email: identity.email } });
    if (existing) {
      const takeover = existing.emailVerifiedAt === null;
      const user = await this.prisma.$transaction(async (tx) => {
        await tx.oAuthAccount.create({
          data: { userId: existing.id, provider: 'GOOGLE', providerAccountId: identity.sub },
        });
        if (takeover) {
          await tx.session.updateMany({
            where: { userId: existing.id, revokedAt: null },
            data: { revokedAt: new Date(), revokedReason: 'GOOGLE_TAKEOVER' },
          });
        }
        return tx.user.update({
          where: { id: existing.id },
          data: takeover ? { emailVerifiedAt: new Date(), passwordHash: null } : {},
          include,
        });
      });
      return this.startActiveSession(user, input.device);
    }

    if (!(await this.config.get('signups.enabled'))) throw Errors.signupsClosed();
    const user = await this.prisma.user.create({
      data: {
        ...(input.locale ? { locale: input.locale } : {}),
        email: identity.email,
        emailVerifiedAt: new Date(),
        displayName: (identity.name ?? identity.email.split('@')[0] ?? 'Limy user').slice(0, 50),
        oauthAccounts: { create: { provider: 'GOOGLE', providerAccountId: identity.sub } },
      },
      include,
    });
    return this.startSession(user, input.device);
  }

  async refresh(refreshToken: string): Promise<AuthResult> {
    const rotated = await this.sessions.rotate(refreshToken);
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: rotated.userId },
      include: USER_INCLUDE,
    });
    return this.buildResult(user, rotated.sessionId, rotated.refreshToken);
  }

  // ---- Email verification ----------------------------------------------------

  async resendVerification(userId: string): Promise<void> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (user.emailVerifiedAt) return;
    await this.sendVerification(user);
  }

  async verifyEmail(token: string): Promise<void> {
    const record = await this.consumeToken(token, 'EMAIL_VERIFY');
    await this.prisma.user.updateMany({
      where: { id: record.userId, emailVerifiedAt: null },
      data: { emailVerifiedAt: new Date() },
    });
  }

  // ---- Passwords -------------------------------------------------------------

  /** Always succeeds from the caller's point of view (no account enumeration). */
  async forgotPassword(email: string): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user || user.status !== 'ACTIVE') return;
    const token = await this.createToken(user.id, 'PASSWORD_RESET', RESET_TTL_MS);
    await this.mail.send(
      resetPasswordMail(
        user.email,
        user.displayName,
        this.link('/reset-password', token),
        mailLang(user.locale),
      ),
    );
  }

  /** Sets a new password, proves inbox ownership (verifies email) and signs out every device. */
  async resetPassword(token: string, newPassword: string): Promise<void> {
    await this.assertPasswordAllowed(newPassword);
    const record = await this.consumeToken(token, 'PASSWORD_RESET');
    const passwordHash = await hashPassword(newPassword);
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: record.userId },
        data: { passwordHash, emailVerifiedAt: record.user.emailVerifiedAt ?? new Date() },
      }),
      this.prisma.authToken.updateMany({
        where: { userId: record.userId, type: 'PASSWORD_RESET', usedAt: null },
        data: { usedAt: new Date() },
      }),
      this.prisma.session.updateMany({
        where: { userId: record.userId, revokedAt: null },
        data: { revokedAt: new Date(), revokedReason: 'PASSWORD_RESET' },
      }),
    ]);
    this.limiter.reset(record.user.email);
  }

  /** Change password while signed in; other devices are signed out, this one stays. */
  async changePassword(
    userId: string,
    sessionId: string,
    current: string,
    next: string,
  ): Promise<void> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (!(await verifyPassword(user.passwordHash, current))) throw Errors.invalidCredentials();
    await this.assertPasswordAllowed(next);
    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash: await hashPassword(next) },
    });
    await this.sessions.revokeAllForUser(userId, 'PASSWORD_CHANGED', sessionId);
  }

  // ---- Internals ---------------------------------------------------------------

  private async assertPasswordAllowed(password: string): Promise<void> {
    if (this.env.PASSWORD_BREACH_CHECK && (await isBreachedPassword(password)))
      throw Errors.breachedPassword();
  }

  private startActiveSession(user: UserWithProviders, device: Device): Promise<AuthResult> {
    if (user.status === 'SUSPENDED') throw Errors.suspended();
    if (user.status !== 'ACTIVE') throw Errors.invalidGoogleToken();
    return this.startSession(user, device);
  }

  private async startSession(user: UserWithProviders, device: Device): Promise<AuthResult> {
    const { sessionId, refreshToken } = await this.sessions.create(user.id, device);
    return this.buildResult(user, sessionId, refreshToken);
  }

  private async buildResult(
    user: UserWithProviders,
    sessionId: string,
    refreshToken: string,
  ): Promise<AuthResult> {
    const accessToken = await this.tokens.issue({ userId: user.id, sessionId });
    return {
      body: { accessToken, expiresIn: this.tokens.ttlSeconds, user: toUserDto(user) },
      refreshToken,
    };
  }

  private async sendVerification(user: User): Promise<void> {
    const token = await this.createToken(user.id, 'EMAIL_VERIFY', VERIFY_TTL_MS);
    await this.mail.send(
      verifyEmailMail(
        user.email,
        user.displayName,
        this.link('/verify-email', token),
        mailLang(user.locale),
      ),
    );
  }

  private async createToken(userId: string, type: TokenType, ttlMs: number): Promise<string> {
    const token = randomToken();
    await this.prisma.authToken.create({
      data: { userId, type, tokenHash: sha256(token), expiresAt: new Date(Date.now() + ttlMs) },
    });
    return token;
  }

  /** Single-use: the conditional update guarantees two concurrent uses can't both succeed. */
  private async consumeToken(token: string, type: TokenType) {
    const record = await this.prisma.authToken.findUnique({
      where: { tokenHash: sha256(token) },
      include: { user: true },
    });
    if (!record || record.type !== type || record.usedAt || record.expiresAt <= new Date()) {
      throw Errors.invalidToken();
    }
    const used = await this.prisma.authToken.updateMany({
      where: { id: record.id, usedAt: null },
      data: { usedAt: new Date() },
    });
    if (used.count !== 1) throw Errors.invalidToken();
    return record;
  }

  private link(path: string, token: string): string {
    // Token in the fragment: never sent to servers, never in access logs or Referer headers.
    return `${this.env.APP_URL.replace(/\/$/, '')}${path}#token=${token}`;
  }
}
