import { updateMeRequestSchema, type User } from '@limy/contracts';
import { Body, Controller, Get, Patch } from '@nestjs/common';
import type { z } from 'zod';

import { type Actor, CurrentActor } from '../auth/actor.js';
import { toUserDto } from '../auth/auth.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

const include = { oauthAccounts: { select: { provider: true } } } as const;

@Controller('me')
export class UsersController {
  constructor(private readonly prisma: PrismaService) {}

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
}
