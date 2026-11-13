import {
  changePassphraseRequestSchema,
  changeRecoveryRequestSchema,
  putKeysRequestSchema,
  resetKeysRequestSchema,
  type ChangePassphraseRequest,
  type ChangeRecoveryRequest,
  type KeysResponse,
  type PutKeysRequest,
} from '@limy/contracts';
import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Patch, Put } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';

import { type Actor, CurrentActor } from '../auth/actor.js';
import { KeysService } from './keys.service.js';

const HOUR = 60 * 60_000;

@Controller('keys')
export class KeysController {
  constructor(private readonly keys: KeysService) {}

  @Get()
  get(@CurrentActor() actor: Actor): Promise<KeysResponse> {
    return this.keys.get(actor.userId);
  }

  @Put()
  @Throttle({ default: { limit: 10, ttl: HOUR } })
  create(
    @CurrentActor() actor: Actor,
    @Body({ schema: putKeysRequestSchema }) body: PutKeysRequest,
  ): Promise<KeysResponse> {
    return this.keys.create(actor.userId, body);
  }

  @Patch('passphrase')
  @Throttle({ default: { limit: 10, ttl: HOUR } })
  changePassphrase(
    @CurrentActor() actor: Actor,
    @Body({ schema: changePassphraseRequestSchema }) body: ChangePassphraseRequest,
  ): Promise<KeysResponse> {
    return this.keys.changePassphrase(actor.userId, body);
  }

  @Patch('recovery')
  @Throttle({ default: { limit: 10, ttl: HOUR } })
  changeRecovery(
    @CurrentActor() actor: Actor,
    @Body({ schema: changeRecoveryRequestSchema }) body: ChangeRecoveryRequest,
  ): Promise<KeysResponse> {
    return this.keys.changeRecovery(actor.userId, body);
  }

  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  @Throttle({ default: { limit: 3, ttl: HOUR } })
  async reset(
    @CurrentActor() actor: Actor,
    @Body({ schema: resetKeysRequestSchema }) _body: unknown,
  ): Promise<void> {
    await this.keys.reset(actor.userId, actor.sessionId);
  }
}
