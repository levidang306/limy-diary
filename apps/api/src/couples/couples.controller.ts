import {
  acceptInviteRequestSchema,
  createCoupleRequestSchema,
  createInviteRequestSchema,
  declineInviteRequestSchema,
  leaveCoupleRequestSchema,
  lookupIdSchema,
  reshareKeyRequestSchema,
  rotateCoupleKeyRequestSchema,
  storeMyKeyRequestSchema,
  updateCoupleProfileRequestSchema,
  type AcceptInviteRequest,
  type CoupleSpaceResponse,
  type CreateCoupleRequest,
  type CreateInviteRequest,
  type InviteInfo,
  type ReshareKeyRequest,
  type RotateCoupleKeyRequest,
  type StoreMyKeyRequest,
  type UpdateCoupleProfileRequest,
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

import { type Actor, CurrentActor } from '../auth/actor.js';
import { CouplesService } from './couples.service.js';

const MINUTE = 60_000;
const lookupParam = { schema: lookupIdSchema };

@Controller()
export class CouplesController {
  constructor(private readonly couples: CouplesService) {}

  @Get('couples/current')
  current(@CurrentActor() a: Actor): Promise<CoupleSpaceResponse> {
    return this.couples.current(a.userId);
  }

  @Post('couples')
  @Throttle({ default: { limit: 10, ttl: 60 * MINUTE } })
  create(
    @CurrentActor() a: Actor,
    @Body({ schema: createCoupleRequestSchema }) body: CreateCoupleRequest,
  ): Promise<CoupleSpaceResponse> {
    return this.couples.create(a.userId, body);
  }

  @Patch('couples/current/profile')
  updateProfile(
    @CurrentActor() a: Actor,
    @Body({ schema: updateCoupleProfileRequestSchema }) body: UpdateCoupleProfileRequest,
  ): Promise<CoupleSpaceResponse> {
    return this.couples.updateProfile(a.userId, body);
  }

  @Post('couples/current/invites')
  @Throttle({ default: { limit: 20, ttl: 60 * MINUTE } })
  createInvite(
    @CurrentActor() a: Actor,
    @Body({ schema: createInviteRequestSchema }) body: CreateInviteRequest,
  ) {
    return this.couples.createInvite(a.userId, body);
  }

  @Delete('couples/current/invites')
  @HttpCode(HttpStatus.NO_CONTENT)
  async revokeInvites(@CurrentActor() a: Actor): Promise<void> {
    await this.couples.revokeInvites(a.userId);
  }

  @Post('couples/current/leave')
  @HttpCode(HttpStatus.NO_CONTENT)
  async leave(
    @CurrentActor() a: Actor,
    @Body({ schema: leaveCoupleRequestSchema }) _body: unknown,
  ): Promise<void> {
    await this.couples.leave(a.userId);
  }

  @Post('couples/current/rotate-key')
  @HttpCode(HttpStatus.OK)
  rotate(
    @CurrentActor() a: Actor,
    @Body({ schema: rotateCoupleKeyRequestSchema }) body: RotateCoupleKeyRequest,
  ): Promise<CoupleSpaceResponse> {
    return this.couples.rotate(a.userId, body);
  }

  @Get('couples/current/entry-keys')
  entryKeys(@CurrentActor() a: Actor) {
    return this.couples.entryKeys(a.userId);
  }

  @Post('couples/current/reshare')
  @HttpCode(HttpStatus.NO_CONTENT)
  async reshare(
    @CurrentActor() a: Actor,
    @Body({ schema: reshareKeyRequestSchema }) body: ReshareKeyRequest,
  ): Promise<void> {
    await this.couples.reshare(a.userId, body);
  }

  @Put('couples/current/my-key')
  storeMyKey(
    @CurrentActor() a: Actor,
    @Body({ schema: storeMyKeyRequestSchema }) body: StoreMyKeyRequest,
  ): Promise<CoupleSpaceResponse> {
    return this.couples.storeMyKey(a.userId, body);
  }

  /** Lookups are rate-limited: the 4-char id is guessable, the 12-char secret behind it is not. */
  @Get('invites/:lookupId')
  @Throttle({ default: { limit: 20, ttl: MINUTE } })
  invite(@Param('lookupId', lookupParam) lookupId: string): Promise<InviteInfo> {
    return this.couples.inviteInfo(lookupId);
  }

  @Post('invites/:lookupId/accept')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: MINUTE } })
  accept(
    @CurrentActor() a: Actor,
    @Param('lookupId', lookupParam) lookupId: string,
    @Body({ schema: acceptInviteRequestSchema }) body: AcceptInviteRequest,
  ): Promise<CoupleSpaceResponse> {
    return this.couples.accept(a.userId, lookupId, body);
  }

  @Post('invites/:lookupId/decline')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Throttle({ default: { limit: 10, ttl: MINUTE } })
  async decline(
    @CurrentActor() a: Actor,
    @Param('lookupId', lookupParam) lookupId: string,
    @Body({ schema: declineInviteRequestSchema }) body: { proof: string },
  ): Promise<void> {
    await this.couples.decline(a.userId, lookupId, body.proof);
  }
}
