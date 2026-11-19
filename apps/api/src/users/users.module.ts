import { Module } from '@nestjs/common';

import { CouplesModule } from '../couples/couples.module.js';
import { MediaModule } from '../media/media.module.js';
import { AccountDeletionService } from './account-deletion.service.js';
import { AccountDeletionSweeper } from './account-deletion.sweeper.js';
import { UsersController } from './users.controller.js';

@Module({
  imports: [MediaModule, CouplesModule],
  controllers: [UsersController],
  providers: [AccountDeletionService, AccountDeletionSweeper],
})
export class UsersModule {}
