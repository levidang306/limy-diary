import {
  adminAccountListSchema,
  adminAccountSchema,
  adminCreateRequestSchema,
  adminEnrollLinkSchema,
  adminUpdateRequestSchema,
  type AdminAccount,
  type AdminAccountList,
  type AdminEnrollLink,
} from '@limy/contracts';
import { Body, Get, HttpCode, HttpStatus, Param, Patch, Post } from '@nestjs/common';
import { z } from 'zod';

import { type AdminActor, AdminController, CurrentAdmin, Requires } from './admin-actor.js';
import { AdminAccountsService } from './admin-accounts.service.js';

const idParam = { schema: z.uuid() };

@AdminController('admins')
export class AdminAccountsController {
  constructor(private readonly accounts: AdminAccountsService) {}

  @Requires('manageAdmins')
  @Get()
  async list(): Promise<AdminAccountList> {
    return adminAccountListSchema.parse({ items: await this.accounts.list() });
  }

  @Requires('manageAdmins')
  @Post()
  async create(
    @CurrentAdmin() admin: AdminActor,
    @Body({ schema: adminCreateRequestSchema }) body: z.output<typeof adminCreateRequestSchema>,
  ): Promise<AdminEnrollLink> {
    return adminEnrollLinkSchema.parse(await this.accounts.create(admin, body));
  }

  @Requires('manageAdmins')
  @Patch(':id')
  async update(
    @CurrentAdmin() admin: AdminActor,
    @Param('id', idParam) id: string,
    @Body({ schema: adminUpdateRequestSchema }) body: z.output<typeof adminUpdateRequestSchema>,
  ): Promise<AdminAccount> {
    return adminAccountSchema.parse(await this.accounts.update(admin, id, body));
  }

  @Requires('manageAdmins')
  @Post(':id/reset')
  @HttpCode(HttpStatus.OK)
  async reset(
    @CurrentAdmin() admin: AdminActor,
    @Param('id', idParam) id: string,
  ): Promise<AdminEnrollLink> {
    return adminEnrollLinkSchema.parse(await this.accounts.reset(admin, id));
  }
}
