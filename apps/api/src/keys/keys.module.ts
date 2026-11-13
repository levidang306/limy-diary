import { Module } from '@nestjs/common';

import { MediaModule } from '../media/media.module.js';

import { KeysController } from './keys.controller.js';
import { KeysService } from './keys.service.js';

@Module({
  imports: [MediaModule],
  controllers: [KeysController],
  providers: [KeysService],
})
export class KeysModule {}
