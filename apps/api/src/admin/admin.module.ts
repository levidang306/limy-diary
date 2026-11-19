import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';

import { LoginLimiter } from '../auth/login-limiter.js';
import { MediaModule } from '../media/media.module.js';
import { AdminAccountsController } from './admin-accounts.controller.js';
import { AdminAccountsService } from './admin-accounts.service.js';
import { AdminAuditController } from './admin-audit.controller.js';
import { AdminAuthController } from './admin-auth.controller.js';
import { AdminAuthService } from './admin-auth.service.js';
import { AdminConfigController } from './admin-config.controller.js';
import { AdminCouplesController } from './admin-couples.controller.js';
import { AdminCouplesService } from './admin-couples.service.js';
import { AdminGuard } from './admin.guard.js';
import { AdminInsightsController } from './admin-insights.controller.js';
import { AdminInsightsService } from './admin-insights.service.js';
import { AdminReportsController } from './admin-reports.controller.js';
import { AdminReportsService } from './admin-reports.service.js';
import { AdminSessions } from './admin-sessions.service.js';
import { AdminUsersController } from './admin-users.controller.js';
import { AdminUsersService } from './admin-users.service.js';
import { AuditService } from './audit.service.js';
import { SecretBox } from './secret-box.js';

/** The admin realm (`/v1/admin`). See docs/SECURITY.md §3 and docs/DATABASE.md §3.1. */
@Module({
  imports: [MediaModule],
  controllers: [
    AdminAuthController,
    AdminUsersController,
    AdminCouplesController,
    AdminReportsController,
    AdminInsightsController,
    AdminConfigController,
    AdminAuditController,
    AdminAccountsController,
  ],
  providers: [
    SecretBox,
    AuditService,
    AdminSessions,
    AdminAuthService,
    AdminUsersService,
    AdminCouplesService,
    AdminReportsService,
    AdminInsightsService,
    AdminAccountsService,
    LoginLimiter,
    { provide: APP_GUARD, useClass: AdminGuard },
  ],
  exports: [AdminAccountsService],
})
export class AdminModule {}
