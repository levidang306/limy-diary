import type { PublicConfig } from '@limy/contracts';
import { Controller, Get, Header } from '@nestjs/common';

import { Public } from '../auth/actor.js';
import { AppConfigService } from './app-config.service.js';

/** What apps need before anyone signs in: sign-ups open, maintenance notice, feature switches. */
@Public()
@Controller('config')
export class AppConfigController {
  constructor(private readonly config: AppConfigService) {}

  @Get()
  @Header('Cache-Control', 'public, max-age=60')
  get(): Promise<PublicConfig> {
    return this.config.publicConfig();
  }
}
