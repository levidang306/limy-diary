import { Module } from '@nestjs/common';

import { MediaController } from './media.controller.js';
import { MediaService } from './media.service.js';
import { MediaSweeper } from './media.sweeper.js';
import { StorageService } from './storage.service.js';

@Module({
  controllers: [MediaController],
  providers: [StorageService, MediaService, MediaSweeper],
  exports: [MediaService, StorageService],
})
export class MediaModule {}
