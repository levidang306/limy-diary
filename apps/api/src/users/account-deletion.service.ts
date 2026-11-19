import { Inject, Injectable, Logger } from '@nestjs/common';

import { RECENT_AUTH_MS } from '../keys/keys.service.js';
import { verifyPassword } from '../auth/passwords.js';
import { Errors } from '../common/errors.js';
import { ENV, type Env } from '../config/env.js';
import { CouplesService } from '../couples/couples.service.js';
import { MailService } from '../mail/mail.service.js';
import { accountDeletedMail, mailLang } from '../mail/templates.js';
import { MediaService } from '../media/media.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

/**
 * Account deletion (GDPR erasure). Two ways in:
 * - the person, from Settings: confirmed with their password (or a sign-in within 10 minutes for
 *   Google-only accounts) and purged at once;
 * - an admin "schedule deletion": locked at once, purged by the sweeper after DELETION_GRACE_DAYS.
 *
 * Purging leaves the couple space like "leave" does (the partner renews the key), deletes the photo
 * objects first (a crash then leaves rows to retry, never unreferenced objects), then the person's
 * notes and reactions, then the user row, which cascades to everything else they own.
 */
@Injectable()
export class AccountDeletionService {
  private readonly logger = new Logger(AccountDeletionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly media: MediaService,
    private readonly couples: CouplesService,
    private readonly mail: MailService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async deleteOwnAccount(userId: string, sessionId: string, password?: string): Promise<void> {
    const [user, session] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({ where: { id: userId } }),
      this.prisma.session.findUniqueOrThrow({ where: { id: sessionId } }),
    ]);
    if (user.passwordHash) {
      if (!password || !(await verifyPassword(user.passwordHash, password)))
        throw Errors.invalidCredentials();
    } else if (Date.now() - session.createdAt.getTime() > RECENT_AUTH_MS) {
      throw Errors.reauthRequired();
    }
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: { status: 'PENDING_DELETION', deletionRequestedAt: now, deletionDueAt: now },
      });
      await tx.session.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: now, revokedReason: 'deletion' },
      });
      await tx.pushDevice.deleteMany({ where: { userId } });
    });
    // Purge now; if storage is unreachable the sweeper finishes the job (the account is already locked).
    await this.purge(userId).catch((err) =>
      this.logger.error({ err }, 'Account purge failed; the sweeper will retry'),
    );
  }

  /** Purge every account whose deletion is due. Returns how many were deleted. */
  async purgeDue(now = new Date()): Promise<number> {
    const due = await this.prisma.user.findMany({
      where: { status: 'PENDING_DELETION', deletionDueAt: { lte: now } },
      select: { id: true },
      take: 20,
    });
    let n = 0;
    for (const u of due) if (await this.purge(u.id)) n++;
    return n;
  }

  /** Delete one account that is PENDING_DELETION. Idempotent; false if it isn't pending. */
  async purge(userId: string): Promise<boolean> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || user.status !== 'PENDING_DELETION') return false;

    await this.couples.leave(userId).catch((err: unknown) => {
      if ((err as { response?: { code?: string } }).response?.code !== 'NO_COUPLE') throw err;
    });
    await this.media.deleteForOwner(userId);
    await this.prisma.$transaction(async (tx) => {
      // Comments and reactions have no FK to users (they hang off entries): remove the person's own.
      await tx.comment.deleteMany({ where: { authorId: userId } });
      await tx.reaction.deleteMany({ where: { userId } });
      await tx.user.delete({ where: { id: userId } });
    });
    this.logger.log({ userId }, 'Account deleted');
    await this.mail.send(
      accountDeletedMail(user.email, user.displayName, this.env.APP_URL, mailLang(user.locale)),
    );
    return true;
  }
}
