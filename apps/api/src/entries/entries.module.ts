import { Module } from '@nestjs/common';

import { EntriesController } from './entries.controller.js';
import { EntriesService } from './entries.service.js';
import { EntriesSweeper } from './entries.sweeper.js';

@Module({
  controllers: [EntriesController],
  providers: [EntriesService, EntriesSweeper],
  exports: [EntriesService],
})
export class EntriesModule {}
