import {
  adminConfigItemSchema,
  adminConfigListSchema,
  adminConfigUpdateSchema,
  CONFIG_DEFINITIONS,
  CONFIG_KEYS,
  configKeySchema,
  type AdminConfigItem,
  type AdminConfigList,
  type ConfigKey,
} from '@limy/contracts';
import { Body, Get, Param, Put } from '@nestjs/common';
import type { z } from 'zod';

import { AppConfigService } from '../app-config/app-config.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { type AdminActor, AdminController, CurrentAdmin, Requires } from './admin-actor.js';
import { AuditService } from './audit.service.js';

type Primitive = string | number | boolean | null;

@AdminController('config')
export class AdminConfigController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
    private readonly audit: AuditService,
  ) {}

  private async items(): Promise<AdminConfigItem[]> {
    const rows = await this.config.rows();
    const admins = await this.prisma.adminUser.findMany({
      where: { id: { in: rows.flatMap((r) => (r.updatedById ? [r.updatedById] : [])) } },
      select: { id: true, email: true },
    });
    return Promise.all(
      CONFIG_KEYS.map(async (key) => {
        const def = CONFIG_DEFINITIONS[key];
        const row = rows.find((r) => r.key === key);
        const value = (await this.config.get(key)) as Primitive;
        return {
          key,
          kind: def.kind,
          description: def.description,
          value,
          defaultValue: def.default as Primitive,
          effectiveValue: this.config.effective(key, value) as Primitive,
          updatedAt: row?.updatedAt.toISOString() ?? null,
          updatedBy: admins.find((a) => a.id === row?.updatedById)?.email ?? null,
        };
      }),
    );
  }

  @Requires('viewStats')
  @Get()
  async list(): Promise<AdminConfigList> {
    return adminConfigListSchema.parse({ items: await this.items() });
  }

  @Requires('manageConfig')
  @Put(':key')
  async update(
    @CurrentAdmin() admin: AdminActor,
    @Param('key', { schema: configKeySchema }) key: ConfigKey,
    @Body({ schema: adminConfigUpdateSchema }) body: z.output<typeof adminConfigUpdateSchema>,
  ): Promise<AdminConfigItem> {
    await this.prisma.$transaction(async (tx) => {
      const { previous, value } = await this.config.set(tx, key, body.value, admin.adminId);
      await this.audit.record(
        tx,
        admin,
        'config.update',
        { type: 'config', id: key },
        {
          from: previous as Primitive,
          to: value as Primitive,
        },
      );
    });
    return adminConfigItemSchema.parse((await this.items()).find((i) => i.key === key));
  }
}
