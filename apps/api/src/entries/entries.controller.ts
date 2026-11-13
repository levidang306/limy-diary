import {
  createEntryRequestSchema,
  entryDaysQuerySchema,
  listEntriesQuerySchema,
  updateEntryRequestSchema,
  type CreateEntryRequest,
  type Entry,
  type EntryDaysResponse,
  type EntryListResponse,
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
    return this.entries.days(actor.userId, query.from, query.to);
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
}
