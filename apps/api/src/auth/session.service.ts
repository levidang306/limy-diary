import type { Platform } from '@limy/contracts';
import { Inject, Injectable, Logger } from '@nestjs/common';

import { ENV, type Env } from '../config/env.js';
import { Errors } from '../common/errors.js';
import { randomToken, sha256 } from '../common/secure-random.js';
import { PrismaService } from '../prisma/prisma.service.js';

/** A rotated refresh token re-presented within this window is treated as a client retry, not theft. */
const REUSE_GRACE_MS = 30_000;

export interface IssuedSession {
  sessionId: string;
  refreshToken: string;
}

@Injectable()
export class SessionService {
  private readonly logger = new Logger(SessionService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  private expiry(from = new Date()): Date {
    return new Date(from.getTime() + this.env.SESSION_IDLE_DAYS * 86_400_000);
  }

  async create(
    userId: string,
    device: { platform: Platform; name?: string },
  ): Promise<IssuedSession> {
    const refreshToken = randomToken();
    const session = await this.prisma.session.create({
      data: {
        userId,
        refreshTokenHash: sha256(refreshToken),
        platform: device.platform,
        deviceName: device.name ?? null,
        expiresAt: this.expiry(),
      },
      select: { id: true },
    });
    return { sessionId: session.id, refreshToken };
  }

  /**
   * Rotate a refresh token. Presenting the *previous* token after the grace window means it was
   * copied by someone else: the whole session is revoked (RFC 9700 refresh-token reuse detection).
   */
  async rotate(refreshToken: string): Promise<IssuedSession & { userId: string }> {
    const hash = sha256(refreshToken);
    const now = new Date();
    const session = await this.prisma.session.findUnique({
      where: { refreshTokenHash: hash },
      include: { user: { select: { status: true } } },
    });

    if (!session) {
      const replayed = await this.prisma.session.findUnique({ where: { previousTokenHash: hash } });
      if (
        replayed &&
        !replayed.revokedAt &&
        now.getTime() - replayed.lastUsedAt.getTime() > REUSE_GRACE_MS
      ) {
        await this.revoke(replayed.id, 'REUSE_DETECTED');
        this.logger.warn(
          { sessionId: replayed.id },
          'Refresh token reuse detected — session revoked',
        );
      }
      throw Errors.invalidRefresh();
    }
    if (session.revokedAt || session.expiresAt <= now) throw Errors.invalidRefresh();
    if (session.user.status !== 'ACTIVE') throw Errors.suspended();

    const next = randomToken();
    // Conditional update: two concurrent refreshes with the same token can't both succeed.
    const updated = await this.prisma.session.updateMany({
      where: { id: session.id, refreshTokenHash: hash, revokedAt: null },
      data: {
        previousTokenHash: hash,
        refreshTokenHash: sha256(next),
        lastUsedAt: now,
        expiresAt: this.expiry(now),
      },
    });
    if (updated.count !== 1) throw Errors.invalidRefresh();
    return { sessionId: session.id, refreshToken: next, userId: session.userId };
  }

  async revoke(sessionId: string, reason: string): Promise<void> {
    await this.prisma.session.updateMany({
      where: { id: sessionId, revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: reason },
    });
  }

  async revokeAllForUser(userId: string, reason: string, exceptSessionId?: string): Promise<void> {
    await this.prisma.session.updateMany({
      where: {
        userId,
        revokedAt: null,
        ...(exceptSessionId ? { id: { not: exceptSessionId } } : {}),
      },
      data: { revokedAt: new Date(), revokedReason: reason },
    });
  }

  /** Revoke by refresh token (logout without a valid access token, e.g. web cookie). */
  async revokeByRefreshToken(refreshToken: string): Promise<void> {
    await this.prisma.session.updateMany({
      where: { refreshTokenHash: sha256(refreshToken), revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: 'LOGOUT' },
    });
  }

  listActive(userId: string) {
    return this.prisma.session.findMany({
      where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { lastUsedAt: 'desc' },
      select: { id: true, platform: true, deviceName: true, createdAt: true, lastUsedAt: true },
    });
  }
}
