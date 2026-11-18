import { Module } from '@nestjs/common';

import { EntriesModule } from '../entries/entries.module.js';
import { SocialController } from './social.controller.js';
import { SocialService } from './social.service.js';

@Module({ imports: [EntriesModule], controllers: [SocialController], providers: [SocialService] })
export class SocialModule {}
