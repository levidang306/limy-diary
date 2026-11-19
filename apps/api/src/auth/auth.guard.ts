import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import { isAdminRoute } from '../admin/admin.guard.js';
import { Errors } from '../common/errors.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { type AuthedRequest, IS_PUBLIC } from './actor.js';
import { TokenService } from './token.service.js';

/**
 * Global guard: every route requires a valid access token unless marked @Public().
 * The session row is checked on every request so sign-out, device revocation and suspension
 * take effect immediately rather than when the 15-minute token expires (one indexed PK lookup).
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tokens: TokenService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [ctx.getHandler(), ctx.getClass()]))
      return true;
    // Admin realm: AdminGuard decides. A user token never authorises anything there.
    if (isAdminRoute(this.reflector, ctx)) return true;

    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    const header = req.headers.authorization;
    const token = header?.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) throw Errors.unauthenticated();

    const claims = await this.tokens.verify(token);
    if (!claims) throw Errors.unauthenticated();

    const session = await this.prisma.session.findUnique({
      where: { id: claims.sessionId },
      select: {
        userId: true,
        revokedAt: true,
        expiresAt: true,
        user: { select: { status: true } },
      },
    });
    if (
      !session ||
      session.userId !== claims.userId ||
      session.revokedAt ||
      session.expiresAt <= new Date()
    ) {
      throw Errors.unauthenticated();
    }
    if (session.user.status !== 'ACTIVE') throw Errors.suspended();

    req.actor = { userId: claims.userId, sessionId: claims.sessionId };
    return true;
  }
}
