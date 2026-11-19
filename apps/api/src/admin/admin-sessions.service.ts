import { Inject, Injectable } from '@nestjs/common';

import { randomToken, sha256 } from '../common/secure-random.js';
import { ENV, type Env } from '../config/env.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AdminActor } from './admin-actor.js';

const TOUCH_EVERY_MS = 60_000;

/** Opaque admin session tokens (HttpOnly cookie). Idle and absolute timeouts; DB-checked on every request. */
@Injectable()
export class AdminSessions {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  get maxAgeMs(): number {
    return this.env.ADMIN_SESSION_MAX_HOURS * 3_600_000;
  }

  async create(
    tx: Prisma.TransactionClient,
    adminId: string,
  ): Promise<{ token: string; sessionId: string; expiresAt: Date }> {
    const token = randomToken();
    const expiresAt = new Date(Date.now() + this.maxAgeMs);
    const row = await tx.adminSession.create({
      data: { adminId, tokenHash: sha256(token), expiresAt },
    });
    return { token, sessionId: row.id, expiresAt };
  }

  async authenticate(token: string, ip: string | undefined): Promise<AdminActor | null> {
    const session = await this.prisma.adminSession.findUnique({
      where: { tokenHash: sha256(token) },
      include: { admin: true },
    });
    const now = Date.now();
    if (!session || session.revokedAt || session.expiresAt.getTime() <= now) return null;
    if (now - session.lastUsedAt.getTime() > this.env.ADMIN_SESSION_IDLE_MINUTES * 60_000) {
      await this.prisma.adminSession.update({
        where: { id: session.id },
        data: { revokedAt: new Date() },
      });
      return null;
    }
    const a = session.admin;
    if (a.disabledAt || !a.passwordHash || !a.totpSecret) return null;
    if (now - session.lastUsedAt.getTime() > TOUCH_EVERY_MS) {
      await this.prisma.adminSession.update({
        where: { id: session.id },
        data: { lastUsedAt: new Date() },
      });
    }
    return { adminId: a.id, sessionId: session.id, email: a.email, role: a.role, ip };
  }

  async expiresAt(sessionId: string): Promise<Date> {
    const s = await this.prisma.adminSession.findUniqueOrThrow({ where: { id: sessionId } });
    return s.expiresAt;
  }

  revoke(sessionId: string) {
    return this.prisma.adminSession.updateMany({
      where: { id: sessionId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  revokeAll(tx: Prisma.TransactionClient, adminId: string) {
    return tx.adminSession.updateMany({
      where: { adminId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
}
