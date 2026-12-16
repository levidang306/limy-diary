import {
  deleteAccountRequestSchema,
  setAvatarRequestSchema,
  updateMeRequestSchema,
  type MemberAvatar,
  type SetAvatarRequest,
  type User,
} from '@limy/contracts';
import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Patch, Put } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { z } from 'zod';

import { type Actor, CurrentActor } from '../auth/actor.js';
import { toUserDto, USER_INCLUDE } from '../auth/auth.service.js';
import { CouplesService } from '../couples/couples.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { AccountDeletionService } from './account-deletion.service.js';

const include = USER_INCLUDE;

@Controller('me')
export class UsersController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly deletion: AccountDeletionService,
    private readonly couples: CouplesService,
  ) {}

  /** Delete my account now (diary, photos, memories and notes I wrote). Can't be undone. */
  @Throttle({ default: { limit: 5, ttl: 15 * 60_000 } })
  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @CurrentActor() actor: Actor,
    @Body({ schema: deleteAccountRequestSchema }) body: z.output<typeof deleteAccountRequestSchema>,
  ): Promise<void> {
    return this.deletion.deleteOwnAccount(actor.userId, actor.sessionId, body.password);
  }

  @Get()
  async me(@CurrentActor() actor: Actor): Promise<User> {
    return toUserDto(
      await this.prisma.user.findUniqueOrThrow({ where: { id: actor.userId }, include }),
    );
  }

  @Patch()
  async update(
    @CurrentActor() actor: Actor,
    @Body({ schema: updateMeRequestSchema }) body: z.output<typeof updateMeRequestSchema>,
  ): Promise<User> {
    return toUserDto(
      await this.prisma.user.update({ where: { id: actor.userId }, data: body, include }),
    );
  }

  @Get('avatar')
  getAvatar(@CurrentActor() actor: Actor): Promise<MemberAvatar | null> {
    return this.couples.getMyAvatar(actor.userId);
  }

  @Put('avatar')
  setAvatar(
    @CurrentActor() actor: Actor,
    @Body({ schema: setAvatarRequestSchema }) body: SetAvatarRequest,
  ): Promise<MemberAvatar> {
    return this.couples.setMyAvatar(actor.userId, body);
  }

  @Delete('avatar')
  @HttpCode(HttpStatus.NO_CONTENT)
  clearAvatar(@CurrentActor() actor: Actor): Promise<void> {
    return this.couples.clearMyAvatar(actor.userId);
  }
}
