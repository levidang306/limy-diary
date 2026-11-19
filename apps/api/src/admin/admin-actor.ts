import {
  applyDecorators,
  Controller,
  createParamDecorator,
  type ExecutionContext,
  SetMetadata,
} from '@nestjs/common';
import type { AdminCapability, AdminRole } from '@limy/contracts';
import { ADMIN_CAPABILITIES } from '@limy/contracts';
import type { Request } from 'express';

export interface AdminActor {
  adminId: string;
  sessionId: string;
  email: string;
  role: AdminRole;
  ip: string | undefined;
}

export type AdminRequest = Request & { admin?: AdminActor };

export const IS_ADMIN_ROUTE = 'limy:isAdminRoute';
export const ADMIN_PUBLIC = 'limy:adminPublic';
export const ADMIN_CAPABILITY = 'limy:adminCapability';

/** Mounts a controller under `/v1/admin/...` in the admin realm (user tokens are never accepted). */
export const AdminController = (path: string) =>
  applyDecorators(Controller(`admin/${path}`), SetMetadata(IS_ADMIN_ROUTE, true));

/**
 * Required on every admin handler: the capability (docs/DATABASE.md §3.1) the caller's role needs.
 * The guard fails closed — an admin route without it is rejected for everyone.
 */
export const Requires = (capability: AdminCapability) => SetMetadata(ADMIN_CAPABILITY, capability);
/** Any signed-in admin, whatever the role (e.g. "who am I"). */
export const AnyAdmin = () => SetMetadata(ADMIN_CAPABILITY, 'any');
/** Login / enrolment: no admin session yet (the client header is still required). */
export const AdminPublic = () => SetMetadata(ADMIN_PUBLIC, true);

export function roleAllows(role: AdminRole, capability: AdminCapability | 'any'): boolean {
  return (
    capability === 'any' || (ADMIN_CAPABILITIES[capability] as readonly AdminRole[]).includes(role)
  );
}

export const CurrentAdmin = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): AdminActor => {
    const admin = ctx.switchToHttp().getRequest<AdminRequest>().admin;
    if (!admin) throw new Error('CurrentAdmin used on a public admin route');
    return admin;
  },
);

/** The request's client IP (Express `trust proxy` aware). */
export const ClientIp = createParamDecorator(
  (_: unknown, ctx: ExecutionContext) => ctx.switchToHttp().getRequest<Request>().ip,
);
