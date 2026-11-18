import {
  createEntryRequestSchema,
  entryDaysQuerySchema,
  listEntriesQuerySchema,
  shareEntryRequestSchema,
  unshareEntryRequestSchema,
  updateEntryRequestSchema,
  type CreateEntryRequest,
  type Entry,
  type EntryDaysResponse,
  type EntryListResponse,
  type ShareEntryRequest,
  type UnshareEntryRequest,
  type UpdateEntryRequest,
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
  Query,
} from '@nestjs/common';
import { z } from 'zod';

import { type Actor, CurrentActor } from '../auth/actor.js';
import { EntriesService } from './entries.service.js';

const idParam = { schema: z.uuid() };

@Controller('entries')
export class EntriesController {
  constructor(private readonly entries: EntriesService) {}

  @Get()
  list(
    @CurrentActor() actor: Actor,
    @Query({ schema: listEntriesQuerySchema }) query: z.output<typeof listEntriesQuerySchema>,
  ): Promise<EntryListResponse> {
    return this.entries.list(actor.userId, query);
  }

  @Get('days')
  days(
    @CurrentActor() actor: Actor,
    @Query({ schema: entryDaysQuerySchema }) query: z.output<typeof entryDaysQuerySchema>,
  ): Promise<EntryDaysResponse> {
    return this.entries.days(actor.userId, query.from, query.to, query.scope);
  }

  @Get(':id')
  get(@CurrentActor() actor: Actor, @Param('id', idParam) id: string): Promise<Entry> {
    return this.entries.get(actor.userId, id);
  }

  @Post()
  create(
    @CurrentActor() actor: Actor,
    @Body({ schema: createEntryRequestSchema }) body: CreateEntryRequest,
  ): Promise<Entry> {
    return this.entries.create(actor.userId, body);
  }

  @Patch(':id')
  update(
    @CurrentActor() actor: Actor,
    @Param('id', idParam) id: string,
    @Body({ schema: updateEntryRequestSchema }) body: UpdateEntryRequest,
  ): Promise<Entry> {
    return this.entries.update(actor.userId, id, body);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@CurrentActor() actor: Actor, @Param('id', idParam) id: string): Promise<void> {
    await this.entries.softDelete(actor.userId, id);
  }

  @Post(':id/restore')
  @HttpCode(HttpStatus.OK)
  restore(@CurrentActor() actor: Actor, @Param('id', idParam) id: string): Promise<Entry> {
    return this.entries.restore(actor.userId, id);
  }

  @Post(':id/purge')
  @HttpCode(HttpStatus.NO_CONTENT)
  async purge(@CurrentActor() actor: Actor, @Param('id', idParam) id: string): Promise<void> {
    await this.entries.purge(actor.userId, id);
  }

  @Post(':id/share')
  @HttpCode(HttpStatus.OK)
  share(
    @CurrentActor() actor: Actor,
    @Param('id', idParam) id: string,
    @Body({ schema: shareEntryRequestSchema }) body: ShareEntryRequest,
  ): Promise<Entry> {
    return this.entries.share(actor.userId, id, body);
  }

  @Post(':id/unshare')
  @HttpCode(HttpStatus.OK)
  unshare(
    @CurrentActor() actor: Actor,
    @Param('id', idParam) id: string,
    @Body({ schema: unshareEntryRequestSchema }) body: UnshareEntryRequest,
  ): Promise<Entry> {
    return this.entries.unshare(actor.userId, id, body);
  }
}
