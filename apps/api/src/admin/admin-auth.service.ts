import type { AdminEnrollStartResponse, AdminMe } from '@limy/contracts';
import { Inject, Injectable } from '@nestjs/common';

import { LoginLimiter } from '../auth/login-limiter.js';
import { hashPassword, isBreachedPassword, verifyPassword } from '../auth/passwords.js';
import { Errors } from '../common/errors.js';
import { randomToken, sha256 } from '../common/secure-random.js';
import { ENV, type Env } from '../config/env.js';
import type { AdminUser, Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AdminActor } from './admin-actor.js';
import { AdminSessions } from './admin-sessions.service.js';
import { AuditService } from './audit.service.js';
import { SecretBox } from './secret-box.js';
import { generateTotpSecret, otpauthUri, verifyTotp } from './totp.js';

const ENROLL_TTL_MS = 72 * 3_600_000;
const totpContext = (adminId: string) => `admin-totp/${adminId}`;

export interface AdminLogin {
  token: string;
  expiresAt: Date;
}

@Injectable()
export class AdminAuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: AdminSessions,
    private readonly audit: AuditService,
    private readonly box: SecretBox,
    private readonly limiter: LoginLimiter,
    @Inject(ENV) private readonly env: Env,
  ) {}

  /** Password + TOTP. One generic error for every failure; failures for real admins are audited. */
  async login(
    input: { email: string; password: string; totp: string },
    ip: string | undefined,
  ): Promise<AdminLogin> {
    const key = `admin:${input.email}`;
    if (this.limiter.isLocked(key)) throw Errors.tooManyAttempts();

    const admin = await this.prisma.adminUser.findUnique({ where: { email: input.email } });
    const passwordOk = await verifyPassword(admin?.passwordHash ?? null, input.password);
    const usable = admin && !admin.disabledAt && admin.passwordHash && admin.totpSecret;
    let step: number | null = null;
    if (usable && passwordOk) {
      step = verifyTotp(
        this.box.open(admin.totpSecret!, totpContext(admin.id)),
        input.totp,
        admin.totpLastStep,
      );
    }

    if (!admin || !usable || !passwordOk || step === null) {
      this.limiter.recordFailure(key);
      if (admin) {
        await this.prisma.$transaction((tx) =>
          this.audit.record(tx, { adminId: admin.id, ip }, 'admin.login_failed', null, {
            factor: !passwordOk ? 'password' : !usable ? 'account' : 'code',
          }),
        );
      }
      throw Errors.invalidAdminLogin();
    }

    return this.prisma.$transaction(async (tx) => {
      // Spend the code: a concurrent login with the same code loses this race.
      const spent = await tx.adminUser.updateMany({
        where: { id: admin.id, OR: [{ totpLastStep: null }, { totpLastStep: { lt: step } }] },
        data: { totpLastStep: step, lastLoginAt: new Date() },
      });
      if (spent.count !== 1) throw Errors.invalidAdminLogin();
      this.limiter.reset(key);
      const session = await this.sessions.create(tx, admin.id);
      await this.audit.record(tx, { adminId: admin.id, ip }, 'admin.login');
      return { token: session.token, expiresAt: session.expiresAt };
    });
  }

  async logout(actor: AdminActor): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.adminSession.updateMany({
        where: { id: actor.sessionId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await this.audit.record(tx, actor, 'admin.logout');
    });
  }

  async me(actor: AdminActor): Promise<AdminMe> {
    const [admin, expiresAt] = await Promise.all([
      this.prisma.adminUser.findUniqueOrThrow({ where: { id: actor.adminId } }),
      this.sessions.expiresAt(actor.sessionId),
    ]);
    return {
      id: admin.id,
      email: admin.email,
      displayName: admin.displayName,
      role: admin.role,
      lastLoginAt: admin.lastLoginAt?.toISOString() ?? null,
      sessionExpiresAt: expiresAt.toISOString(),
    };
  }

  // ---- Enrolment (invite or reset) ---------------------------------------------------

  /** New one-time enrolment link; clears the password and authenticator, ends all sessions. */
  async issueEnrollment(
    tx: Prisma.TransactionClient,
    adminId: string,
  ): Promise<{ url: string; expiresAt: Date }> {
    const token = randomToken();
    const expiresAt = new Date(Date.now() + ENROLL_TTL_MS);
    await tx.adminUser.update({
      where: { id: adminId },
      data: {
        enrollTokenHash: sha256(token),
        enrollExpiresAt: expiresAt,
        passwordHash: null,
        totpSecret: null,
        totpLastStep: null,
      },
    });
    await this.sessions.revokeAll(tx, adminId);
    return { url: `${this.env.ADMIN_URL.replace(/\/$/, '')}/#enroll=${token}`, expiresAt };
  }

  private async byEnrollToken(token: string): Promise<AdminUser> {
    const admin = await this.prisma.adminUser.findUnique({
      where: { enrollTokenHash: sha256(token) },
    });
    if (!admin || admin.disabledAt || !admin.enrollExpiresAt || admin.enrollExpiresAt <= new Date())
      throw Errors.invalidToken();
    return admin;
  }

  /**
   * Authenticator secret for the person enrolling. Repeated calls with the same link return the same
   * pending secret (a reloaded page or a double-mounted effect must not invalidate the QR on screen);
   * a new link (reset) starts from scratch because issueEnrollment clears it.
   */
  async enrollStart(token: string, ip: string | undefined): Promise<AdminEnrollStartResponse> {
    const admin = await this.byEnrollToken(token);
    let secret = admin.totpSecret ? this.box.open(admin.totpSecret, totpContext(admin.id)) : null;
    if (!secret) {
      const fresh = generateTotpSecret();
      await this.prisma.$transaction(async (tx) => {
        const set = await tx.adminUser.updateMany({
          where: { id: admin.id, totpSecret: null },
          data: { totpSecret: this.box.seal(fresh, totpContext(admin.id)), totpLastStep: null },
        });
        if (set.count === 1)
          await this.audit.record(tx, { adminId: admin.id, ip }, 'admin.enroll_start');
      });
      // A concurrent call may have won the race: use whatever is stored now.
      const stored = await this.prisma.adminUser.findUniqueOrThrow({ where: { id: admin.id } });
      secret = this.box.open(stored.totpSecret!, totpContext(admin.id));
    }
    return {
      email: admin.email,
      displayName: admin.displayName,
      otpauthUri: otpauthUri(secret, admin.email),
      secret,
    };
  }

  /** Set the password and confirm the authenticator with a code; signs the admin in. */
  async enrollFinish(
    input: { token: string; password: string; totp: string },
    ip: string | undefined,
  ): Promise<AdminLogin> {
    const admin = await this.byEnrollToken(input.token);
    if (!admin.totpSecret) throw Errors.invalidToken();
    const step = verifyTotp(
      this.box.open(admin.totpSecret, totpContext(admin.id)),
      input.totp,
      admin.totpLastStep,
    );
    if (step === null) throw Errors.invalidTotp();
    if (this.env.PASSWORD_BREACH_CHECK && (await isBreachedPassword(input.password)))
      throw Errors.breachedPassword();
    const passwordHash = await hashPassword(input.password);

    return this.prisma.$transaction(async (tx) => {
      const done = await tx.adminUser.updateMany({
        where: { id: admin.id, enrollTokenHash: admin.enrollTokenHash },
        data: {
          passwordHash,
          totpLastStep: step,
          enrollTokenHash: null,
          enrollExpiresAt: null,
          lastLoginAt: new Date(),
        },
      });
      if (done.count !== 1) throw Errors.invalidToken();
      await this.audit.record(tx, { adminId: admin.id, ip }, 'admin.enroll');
      const session = await this.sessions.create(tx, admin.id);
      return { token: session.token, expiresAt: session.expiresAt };
    });
  }
}
