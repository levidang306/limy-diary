import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';

import { ENV, type Env } from '../config/env.js';
import { EntriesService } from './entries.service.js';

const EVERY_MS = 6 * 60 * 60 * 1000;

/**
 * Empties "Recently deleted" after the retention period. A plain timer inside the single API process
 * (ARCHITECTURE.md §3.3: no queue until we need one). The delete is idempotent, so running it on
 * several instances later is harmless.
 */
@Injectable()
export class EntriesSweeper implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(EntriesSweeper.name);
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly entries: EntriesService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  onModuleInit(): void {
    if (this.env.NODE_ENV === 'test') return;
    const run = () =>
      this.entries
        .purgeExpired()
        .then((n) => n > 0 && this.logger.log({ purged: n }, 'Purged expired deleted entries'))
        .catch((err) => this.logger.error({ err }, 'Entry purge failed'));
    this.timer = setInterval(run, EVERY_MS);
    this.timer.unref();
    setTimeout(run, 30_000).unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }
}
