import { createParamDecorator, type ExecutionContext, SetMetadata } from '@nestjs/common';
import type { Request } from 'express';

/** The authenticated caller, attached to the request by AuthGuard. */
export interface Actor {
  userId: string;
  sessionId: string;
}

export type AuthedRequest = Request & { actor?: Actor };

export const IS_PUBLIC = 'limy:isPublic';
/** Opt a route out of authentication. Everything else requires a valid session (deny by default). */
export const Public = () => SetMetadata(IS_PUBLIC, true);

export const CurrentActor = createParamDecorator((_: unknown, ctx: ExecutionContext): Actor => {
  const actor = ctx.switchToHttp().getRequest<AuthedRequest>().actor;
  if (!actor) throw new Error('CurrentActor used on a public route');
  return actor;
});
