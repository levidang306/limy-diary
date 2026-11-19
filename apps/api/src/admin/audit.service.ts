import { Injectable } from '@nestjs/common';

import type { Prisma } from '../generated/prisma/client.js';
import type { AdminActor } from './admin-actor.js';
import { SecretBox } from './secret-box.js';

export type AuditMetadata = Record<string, string | number | boolean | null>;

/**
 * Append-only admin audit log. Always called with the transaction that makes the change, so a
 * change without its audit row can't be committed. Metadata holds reasons and before/after values
 * — never secrets or diary content.
 */
@Injectable()
export class AuditService {
  constructor(private readonly box: SecretBox) {}

  async record(
    tx: Prisma.TransactionClient,
    actor: Pick<AdminActor, 'adminId' | 'ip'>,
    action: string,
    target?: { type: string; id: string } | null,
    metadata?: AuditMetadata,
  ): Promise<void> {
    await tx.adminAuditLog.create({
      data: {
        adminId: actor.adminId,
        action,
        targetType: target?.type ?? null,
        targetId: target?.id ?? null,
        metadata: metadata ?? undefined,
        ipHash: this.box.ipHash(actor.ip),
      },
    });
  }
}
