import {
  adminCan,
  adminOverviewSchema,
  adminStorageSchema,
  adminSystemSchema,
  type AdminOverview,
  type AdminStorage,
  type AdminSystem,
} from '@limy/contracts';
import { Get } from '@nestjs/common';

import { type AdminActor, AdminController, CurrentAdmin, Requires } from './admin-actor.js';
import { AdminInsightsService } from './admin-insights.service.js';

@AdminController('')
export class AdminInsightsController {
  constructor(private readonly insights: AdminInsightsService) {}

  @Requires('viewStats')
  @Get('stats/overview')
  async overview(): Promise<AdminOverview> {
    return adminOverviewSchema.parse(await this.insights.overview());
  }

  /** Analysts get aggregates only: the largest-accounts list (emails) needs viewUsers. */
  @Requires('viewStats')
  @Get('stats/storage')
  async storage(@CurrentAdmin() admin: AdminActor): Promise<AdminStorage> {
    return adminStorageSchema.parse(
      await this.insights.storageStats(adminCan(admin.role, 'viewUsers')),
    );
  }

  @Requires('viewStats')
  @Get('system')
  async system(): Promise<AdminSystem> {
    return adminSystemSchema.parse(await this.insights.system());
  }
}
