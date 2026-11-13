import {
  createUploadsRequestSchema,
  type CreateUploadsRequest,
  type CreateUploadsResponse,
  type StorageUsage,
} from '@limy/contracts';
import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';

import { type Actor, CurrentActor } from '../auth/actor.js';
import { MediaService } from './media.service.js';

@Controller()
export class MediaController {
  constructor(private readonly media: MediaService) {}

  @Post('media/uploads')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  createUploads(
    @CurrentActor() actor: Actor,
    @Body({ schema: createUploadsRequestSchema }) body: CreateUploadsRequest,
  ): Promise<CreateUploadsResponse> {
    return this.media.createUploads(actor.userId, body);
  }

  @Post('media/:id/complete')
  @HttpCode(HttpStatus.NO_CONTENT)
  async complete(
    @CurrentActor() actor: Actor,
    @Param('id', { schema: z.uuid() }) id: string,
  ): Promise<void> {
    await this.media.complete(actor.userId, id);
  }

  @Get('me/storage')
  usage(@CurrentActor() actor: Actor): Promise<StorageUsage> {
    return this.media.usage(actor.userId);
  }
}
