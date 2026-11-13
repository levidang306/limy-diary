import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';

import { ENV, type Env } from '../config/env.js';
import { MediaService } from './media.service.js';

const EVERY_MS = 60 * 60 * 1000;

/** Hourly removal of abandoned uploads and detached photos (objects first, then rows). */
@Injectable()
export class MediaSweeper implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MediaSweeper.name);
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly media: MediaService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  onModuleInit(): void {
    if (this.env.NODE_ENV === 'test') return;
    const run = () =>
      this.media
        .sweepOrphans()
        .then((n) => n > 0 && this.logger.log({ removed: n }, 'Removed orphaned photos'))
        .catch((err) => this.logger.error({ err }, 'Photo sweep failed'));
    this.timer = setInterval(run, EVERY_MS);
    this.timer.unref();
    setTimeout(run, 60_000).unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }
}
