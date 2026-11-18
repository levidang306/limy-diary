import { Global, Module } from '@nestjs/common';

import { ENV, type Env } from '../config/env.js';
import {
  ExpoPushTransport,
  NotificationsService,
  PUSH_TRANSPORT,
} from './notifications.service.js';
import { PushDevicesController } from './push-devices.controller.js';

@Global()
@Module({
  controllers: [PushDevicesController],
  providers: [
    {
      provide: PUSH_TRANSPORT,
      inject: [ENV],
      useFactory: (env: Env) => new ExpoPushTransport(env.EXPO_ACCESS_TOKEN),
    },
    NotificationsService,
  ],
  exports: [NotificationsService],
})
export class NotificationsModule {}
