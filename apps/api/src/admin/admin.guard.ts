import {
  ADMIN_CLIENT,
  ADMIN_SESSION_COOKIE,
  CLIENT_HEADER,
  type AdminCapability,
} from '@limy/contracts';
import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import { Errors } from '../common/errors.js';
import {
  ADMIN_CAPABILITY,
  ADMIN_PUBLIC,
  type AdminRequest,
  IS_ADMIN_ROUTE,
  roleAllows,
} from './admin-actor.js';
import { AdminSessions } from './admin-sessions.service.js';

/** True for any route in the admin realm — by metadata, and by path as a backstop. */
export function isAdminRoute(reflector: Reflector, ctx: ExecutionContext): boolean {
  if (reflector.getAllAndOverride<boolean>(IS_ADMIN_ROUTE, [ctx.getHandler(), ctx.getClass()]))
    return true;
  const path = ctx.switchToHttp().getRequest<AdminRequest>().path ?? '';
  return /^\/v1\/+admin(\/|$)/i.test(path);
}

/**
 * Global guard for the admin realm. Every admin request must carry `X-Limy-Client: admin` (forces a
 * CORS preflight, so only the allow-listed dashboard origin can use the cookie) and, except for
 * login/enrolment, a live admin session whose role has the route's capability. User access tokens
 * mean nothing here; the user AuthGuard in turn ignores admin routes.
 */
@Injectable()
export class AdminGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly sessions: AdminSessions,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    if (!isAdminRoute(this.reflector, ctx)) return true;
    const req = ctx.switchToHttp().getRequest<AdminRequest>();
    if (req.headers[CLIENT_HEADER.toLowerCase()] !== ADMIN_CLIENT)
      throw Errors.missingClientHeader();

    const targets = [ctx.getHandler(), ctx.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(ADMIN_PUBLIC, targets)) return true;

    const token = (req as AdminRequest & { cookies?: Record<string, string> }).cookies?.[
      ADMIN_SESSION_COOKIE
    ];
    if (!token) throw Errors.unauthenticated();
    const actor = await this.sessions.authenticate(token, req.ip);
    if (!actor) throw Errors.unauthenticated();

    const capability = this.reflector.getAllAndOverride<AdminCapability | 'any' | undefined>(
      ADMIN_CAPABILITY,
      targets,
    );
    // Fail closed: a handler that forgot to declare what it needs is usable by nobody.
    if (!capability || !roleAllows(actor.role, capability)) throw Errors.adminForbidden();
    req.admin = actor;
    return true;
  }
}
