import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';

import { ENV, type Env } from '../config/env.js';
import { AccountDeletionService } from './account-deletion.service.js';

const EVERY_MS = 60 * 60 * 1000;

/** Hourly: purge accounts whose deletion is due (admin-scheduled ones, and retries). */
@Injectable()
export class AccountDeletionSweeper implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AccountDeletionSweeper.name);
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly deletion: AccountDeletionService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  onModuleInit(): void {
    if (this.env.NODE_ENV === 'test') return;
    const run = () =>
      this.deletion
        .purgeDue()
        .then((n) => n > 0 && this.logger.log({ deleted: n }, 'Purged deleted accounts'))
        .catch((err) => this.logger.error({ err }, 'Account purge failed'));
    this.timer = setInterval(run, EVERY_MS);
    this.timer.unref();
    setTimeout(run, 45_000).unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }
}
