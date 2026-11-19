import {
  adminCoupleDetailSchema,
  adminCoupleListQuerySchema,
  adminCoupleListResponseSchema,
  type AdminCoupleDetail,
  type AdminCoupleListResponse,
} from '@limy/contracts';
import { Get, Param, Query } from '@nestjs/common';
import { z } from 'zod';

import { AdminController, Requires } from './admin-actor.js';
import { AdminCouplesService } from './admin-couples.service.js';

@AdminController('couples')
export class AdminCouplesController {
  constructor(private readonly couples: AdminCouplesService) {}

  @Requires('viewCouples')
  @Get()
  async list(
    @Query({ schema: adminCoupleListQuerySchema }) q: z.output<typeof adminCoupleListQuerySchema>,
  ): Promise<AdminCoupleListResponse> {
    return adminCoupleListResponseSchema.parse(await this.couples.list(q));
  }

  @Requires('viewCouples')
  @Get(':id')
  async detail(@Param('id', { schema: z.uuid() }) id: string): Promise<AdminCoupleDetail> {
    return adminCoupleDetailSchema.parse(await this.couples.detail(id));
  }
}
