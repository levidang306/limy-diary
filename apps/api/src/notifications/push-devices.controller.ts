import { registerPushDeviceRequestSchema, type RegisterPushDeviceRequest } from '@limy/contracts';
import { Body, Controller, Delete, HttpCode, HttpStatus, Param, Put } from '@nestjs/common';
import { z } from 'zod';

import { type Actor, CurrentActor } from '../auth/actor.js';
import { PrismaService } from '../prisma/prisma.service.js';

@Controller('me/push-devices')
export class PushDevicesController {
  constructor(private readonly prisma: PrismaService) {}

  /** Register (or move) this device's push token to the signed-in user. */
  @Put()
  @HttpCode(HttpStatus.NO_CONTENT)
  async register(
    @CurrentActor() a: Actor,
    @Body({ schema: registerPushDeviceRequestSchema }) body: RegisterPushDeviceRequest,
  ): Promise<void> {
    await this.prisma.pushDevice.upsert({
      where: { token: body.token },
      create: { userId: a.userId, token: body.token, platform: body.platform },
      update: { userId: a.userId, platform: body.platform, lastSeenAt: new Date() },
    });
  }

  @Delete(':token')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @CurrentActor() a: Actor,
    @Param('token', { schema: z.string().max(200) }) token: string,
  ): Promise<void> {
    await this.prisma.pushDevice.deleteMany({ where: { token, userId: a.userId } });
  }
}
