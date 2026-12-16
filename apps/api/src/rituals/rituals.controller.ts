import {
  createBucketItemRequestSchema,
  createLoveNoteRequestSchema,
  createMilestoneRequestSchema,
  createTimeCapsuleRequestSchema,
  dailyQuestionQuerySchema,
  submitDailyAnswerRequestSchema,
  updateBucketItemRequestSchema,
  updateMilestoneRequestSchema,
  upsertPulseRequestSchema,
  type BucketListResponse,
  type CoupleBucketItem,
  type CoupleMilestoneItem,
  type CouplePulseItem,
  type CouplePulsesResponse,
  type CreateBucketItemRequest,
  type CreateLoveNoteRequest,
  type CreateMilestoneRequest,
  type CreateTimeCapsuleRequest,
  type DailyQuestionHistoryResponse,
  type DailyQuestionStatus,
  type LoveNote,
  type LoveNoteListResponse,
  type MilestoneListResponse,
  type SubmitDailyAnswerRequest,
  type TimeCapsule,
  type TimeCapsuleListResponse,
  type UpdateBucketItemRequest,
  type UpdateMilestoneRequest,
  type UpsertPulseRequest,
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
  Query,
} from '@nestjs/common';
import { z } from 'zod';

import { type Actor, CurrentActor } from '../auth/actor.js';
import { RitualsService } from './rituals.service.js';

const idParam = { schema: z.uuid() };

@Controller()
export class RitualsController {
  constructor(private readonly rituals: RitualsService) {}

  // ---- Mutual Daily Questions ----------------------------------------------------------

  @Get('couples/current/daily-question')
  dailyQuestion(
    @CurrentActor() actor: Actor,
    @Query({ schema: dailyQuestionQuerySchema }) query: z.output<typeof dailyQuestionQuerySchema>,
  ): Promise<DailyQuestionStatus> {
    return this.rituals.getDailyQuestion(actor.userId, query.date, query.promptId);
  }

  @Put('couples/current/daily-question')
  submitDailyAnswer(
    @CurrentActor() actor: Actor,
    @Body({ schema: submitDailyAnswerRequestSchema }) body: SubmitDailyAnswerRequest,
  ): Promise<DailyQuestionStatus> {
    return this.rituals.submitDailyAnswer(actor.userId, body);
  }

  @Get('couples/current/daily-question/history')
  dailyQuestionHistory(@CurrentActor() actor: Actor): Promise<DailyQuestionHistoryResponse> {
    return this.rituals.dailyQuestionHistory(actor.userId);
  }

  // ---- Live Mood & Timezone Pulse ------------------------------------------------------

  @Get('couples/current/pulses')
  pulses(@CurrentActor() actor: Actor): Promise<CouplePulsesResponse> {
    return this.rituals.getPulses(actor.userId);
  }

  @Put('couples/current/pulse')
  upsertPulse(
    @CurrentActor() actor: Actor,
    @Body({ schema: upsertPulseRequestSchema }) body: UpsertPulseRequest,
  ): Promise<CouplePulseItem> {
    return this.rituals.upsertPulse(actor.userId, body);
  }

  // ---- Quick Love Notes ----------------------------------------------------------------

  @Get('couples/current/love-notes')
  loveNotes(@CurrentActor() actor: Actor): Promise<LoveNoteListResponse> {
    return this.rituals.listLoveNotes(actor.userId);
  }

  @Post('couples/current/love-notes')
  createLoveNote(
    @CurrentActor() actor: Actor,
    @Body({ schema: createLoveNoteRequestSchema }) body: CreateLoveNoteRequest,
  ): Promise<LoveNote> {
    return this.rituals.createLoveNote(actor.userId, body);
  }

  @Post('couples/current/love-notes/:id/seen')
  @HttpCode(HttpStatus.OK)
  markLoveNoteSeen(
    @CurrentActor() actor: Actor,
    @Param('id', idParam) id: string,
  ): Promise<LoveNote> {
    return this.rituals.markLoveNoteSeen(actor.userId, id);
  }

  @Delete('couples/current/love-notes/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  deleteLoveNote(@CurrentActor() actor: Actor, @Param('id', idParam) id: string): Promise<void> {
    return this.rituals.deleteLoveNote(actor.userId, id);
  }

  // ---- Milestones & LDR Countdowns -----------------------------------------------------

  @Get('couples/current/milestones')
  milestones(@CurrentActor() actor: Actor): Promise<MilestoneListResponse> {
    return this.rituals.listMilestones(actor.userId);
  }

  @Post('couples/current/milestones')
  createMilestone(
    @CurrentActor() actor: Actor,
    @Body({ schema: createMilestoneRequestSchema }) body: CreateMilestoneRequest,
  ): Promise<CoupleMilestoneItem> {
    return this.rituals.createMilestone(actor.userId, body);
  }

  @Patch('couples/current/milestones/:id')
  updateMilestone(
    @CurrentActor() actor: Actor,
    @Param('id', idParam) id: string,
    @Body({ schema: updateMilestoneRequestSchema }) body: UpdateMilestoneRequest,
  ): Promise<CoupleMilestoneItem> {
    return this.rituals.updateMilestone(actor.userId, id, body);
  }

  @Delete('couples/current/milestones/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  deleteMilestone(@CurrentActor() actor: Actor, @Param('id', idParam) id: string): Promise<void> {
    return this.rituals.deleteMilestone(actor.userId, id);
  }

  // ---- Shared Bucket List --------------------------------------------------------------

  @Get('couples/current/bucket')
  bucket(@CurrentActor() actor: Actor): Promise<BucketListResponse> {
    return this.rituals.listBucket(actor.userId);
  }

  @Post('couples/current/bucket')
  createBucketItem(
    @CurrentActor() actor: Actor,
    @Body({ schema: createBucketItemRequestSchema }) body: CreateBucketItemRequest,
  ): Promise<CoupleBucketItem> {
    return this.rituals.createBucketItem(actor.userId, body);
  }

  @Patch('couples/current/bucket/:id')
  updateBucketItem(
    @CurrentActor() actor: Actor,
    @Param('id', idParam) id: string,
    @Body({ schema: updateBucketItemRequestSchema }) body: UpdateBucketItemRequest,
  ): Promise<CoupleBucketItem> {
    return this.rituals.updateBucketItem(actor.userId, id, body);
  }

  @Delete('couples/current/bucket/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  deleteBucketItem(@CurrentActor() actor: Actor, @Param('id', idParam) id: string): Promise<void> {
    return this.rituals.deleteBucketItem(actor.userId, id);
  }

  // ---- Time-Capsule Letters ------------------------------------------------------------

  @Get('capsules')
  listCapsules(@CurrentActor() actor: Actor): Promise<TimeCapsuleListResponse> {
    return this.rituals.listCapsules(actor.userId);
  }

  @Post('capsules')
  createCapsule(
    @CurrentActor() actor: Actor,
    @Body({ schema: createTimeCapsuleRequestSchema }) body: CreateTimeCapsuleRequest,
  ): Promise<TimeCapsule> {
    return this.rituals.createCapsule(actor.userId, body);
  }

  @Post('capsules/:id/open')
  @HttpCode(HttpStatus.OK)
  openCapsule(
    @CurrentActor() actor: Actor,
    @Param('id', idParam) id: string,
  ): Promise<TimeCapsule> {
    return this.rituals.openCapsule(actor.userId, id);
  }

  @Delete('capsules/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  deleteCapsule(@CurrentActor() actor: Actor, @Param('id', idParam) id: string): Promise<void> {
    return this.rituals.deleteCapsule(actor.userId, id);
  }
}
