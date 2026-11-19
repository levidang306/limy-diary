import { Global, Module } from '@nestjs/common';

import { AppConfigController } from './app-config.controller.js';
import { AppConfigService } from './app-config.service.js';

@Global()
@Module({
  controllers: [AppConfigController],
  providers: [AppConfigService],
  exports: [AppConfigService],
})
export class AppConfigModule {}
