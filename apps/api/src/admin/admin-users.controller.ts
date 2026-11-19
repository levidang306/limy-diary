import {
  adminReasonRequestSchema,
  adminUserDetailSchema,
  adminUserListQuerySchema,
  adminUserListResponseSchema,
  type AdminUserDetail,
  type AdminUserListResponse,
} from '@limy/contracts';
import { Body, Delete, Get, HttpCode, HttpStatus, Param, Post, Query } from '@nestjs/common';
import { z } from 'zod';

import { type AdminActor, AdminController, CurrentAdmin, Requires } from './admin-actor.js';
import { AdminUsersService } from './admin-users.service.js';

const idParam = { schema: z.uuid() };
type Reason = z.output<typeof adminReasonRequestSchema>;

@AdminController('users')
export class AdminUsersController {
  constructor(private readonly users: AdminUsersService) {}

  @Requires('viewUsers')
  @Get()
  async list(
    @Query({ schema: adminUserListQuerySchema }) q: z.output<typeof adminUserListQuerySchema>,
  ): Promise<AdminUserListResponse> {
    return adminUserListResponseSchema.parse(await this.users.list(q));
  }

  @Requires('viewUsers')
  @Get(':id')
  async detail(@Param('id', idParam) id: string): Promise<AdminUserDetail> {
    return adminUserDetailSchema.parse(await this.users.detail(id));
  }

  @Requires('suspendUsers')
  @Post(':id/suspend')
  @HttpCode(HttpStatus.NO_CONTENT)
  suspend(
    @CurrentAdmin() admin: AdminActor,
    @Param('id', idParam) id: string,
    @Body({ schema: adminReasonRequestSchema }) body: Reason,
  ): Promise<void> {
    return this.users.suspend(admin, id, body.reason);
  }

  @Requires('suspendUsers')
  @Post(':id/reactivate')
  @HttpCode(HttpStatus.NO_CONTENT)
  reactivate(
    @CurrentAdmin() admin: AdminActor,
    @Param('id', idParam) id: string,
    @Body({ schema: adminReasonRequestSchema }) body: Reason,
  ): Promise<void> {
    return this.users.reactivate(admin, id, body.reason);
  }

  /** "Delete" schedules deletion; a reason is required (sent as the body). */
  @Requires('deleteUsers')
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @CurrentAdmin() admin: AdminActor,
    @Param('id', idParam) id: string,
    @Body({ schema: adminReasonRequestSchema }) body: Reason,
  ): Promise<void> {
    return this.users.scheduleDeletion(admin, id, body.reason);
  }
}
