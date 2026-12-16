import { Module } from '@nestjs/common';

import { RitualsController } from './rituals.controller.js';
import { RitualsService } from './rituals.service.js';

@Module({
  controllers: [RitualsController],
  providers: [RitualsService],
  exports: [RitualsService],
})
export class RitualsModule {}
