import {
  createCommentRequestSchema,
  reactionKindSchema,
  updateCommentRequestSchema,
  type CreateCommentRequest,
  type ReactionKind,
} from '@limy/contracts';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';

import { type Actor, CurrentActor } from '../auth/actor.js';
import { SocialService } from './social.service.js';

const id = { schema: z.uuid() };
const kind = { schema: reactionKindSchema };

@Controller()
export class SocialController {
  constructor(private readonly social: SocialService) {}

  @Put('entries/:id/reactions/:kind')
  @HttpCode(HttpStatus.NO_CONTENT)
  async react(
    @CurrentActor() a: Actor,
    @Param('id', id) entryId: string,
    @Param('kind', kind) k: ReactionKind,
  ): Promise<void> {
    await this.social.react(a.userId, entryId, k);
  }

  @Delete('entries/:id/reactions/:kind')
  @HttpCode(HttpStatus.NO_CONTENT)
  async unreact(
    @CurrentActor() a: Actor,
    @Param('id', id) entryId: string,
    @Param('kind', kind) k: ReactionKind,
  ): Promise<void> {
    await this.social.unreact(a.userId, entryId, k);
  }

  @Get('entries/:id/comments')
  list(@CurrentActor() a: Actor, @Param('id', id) entryId: string) {
    return this.social.list(a.userId, entryId);
  }

  @Post('entries/:id/comments')
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  create(
    @CurrentActor() a: Actor,
    @Param('id', id) entryId: string,
    @Body({ schema: createCommentRequestSchema }) body: CreateCommentRequest,
  ) {
    return this.social.create(a.userId, entryId, body);
  }

  @Patch('comments/:id')
  update(
    @CurrentActor() a: Actor,
    @Param('id', id) commentId: string,
    @Body({ schema: updateCommentRequestSchema }) body: { ciphertext: string },
  ) {
    return this.social.update(a.userId, commentId, body.ciphertext);
  }

  @Delete('comments/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@CurrentActor() a: Actor, @Param('id', id) commentId: string): Promise<void> {
    await this.social.remove(a.userId, commentId);
  }
}
