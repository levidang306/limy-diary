import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { LoggerModule } from 'nestjs-pino';

import { AdminModule } from './admin/admin.module.js';
import { AppConfigModule } from './app-config/app-config.module.js';
import { AuthModule } from './auth/auth.module.js';
import { loggerParams } from './common/logging.js';
import { ENV, type Env } from './config/env.js';
import { EnvModule } from './config/env.module.js';
import { CouplesModule } from './couples/couples.module.js';
import { EntriesModule } from './entries/entries.module.js';
import { HealthModule } from './health/health.module.js';
import { KeysModule } from './keys/keys.module.js';
import { MailModule } from './mail/mail.module.js';
import { NotificationsModule } from './notifications/notifications.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { ReportsModule } from './reports/reports.module.js';
import { RitualsModule } from './rituals/rituals.module.js';
import { SocialModule } from './social/social.module.js';
import { UsersModule } from './users/users.module.js';

@Module({
  imports: [
    EnvModule,
    LoggerModule.forRootAsync({ inject: [ENV], useFactory: (env: Env) => loggerParams(env) }),
    // Per-IP default; sensitive routes set tighter limits with @Throttle(). In-memory store is fine for
    // a single API instance — switch to a shared store before running more than one.
    ThrottlerModule.forRoot({ throttlers: [{ name: 'default', ttl: 60_000, limit: 120 }] }),
    PrismaModule,
    AppConfigModule,
    MailModule,
    NotificationsModule,
    HealthModule,
    AuthModule,
    UsersModule,
    KeysModule,
    EntriesModule,
    CouplesModule,
    SocialModule,
    RitualsModule,
    ReportsModule,
    AdminModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
