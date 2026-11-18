import { Module } from '@nestjs/common';

import { MediaModule } from '../media/media.module.js';

import { EntriesController } from './entries.controller.js';
import { EntriesService } from './entries.service.js';
import { EntriesSweeper } from './entries.sweeper.js';
import { TimelineController } from './timeline.controller.js';

@Module({
  imports: [MediaModule],
  controllers: [EntriesController, TimelineController],
  providers: [EntriesService, EntriesSweeper],
  exports: [EntriesService],
})
export class EntriesModule {}
