import {
  getDailyPrompt,
  type BucketListResponse,
  type CoupleBucketItem as BucketDto,
  type CoupleMilestoneItem as MilestoneDto,
  type CouplePulseItem as PulseDto,
  type CouplePulsesResponse,
  type CreateBucketItemRequest,
  type CreateLoveNoteRequest,
  type CreateMilestoneRequest,
  type CreateTimeCapsuleRequest,
  type DailyAnswerItem,
  type DailyQuestionHistoryResponse,
  type DailyQuestionStatus,
  type LoveNote as LoveNoteDto,
  type LoveNoteListResponse,
  type MilestoneListResponse,
  type SubmitDailyAnswerRequest,
  type TimeCapsule as TimeCapsuleDto,
  type TimeCapsuleListResponse,
  type UpdateBucketItemRequest,
  type UpdateMilestoneRequest,
  type UpsertPulseRequest,
} from '@limy/contracts';
import { Injectable } from '@nestjs/common';

import { Errors } from '../common/errors.js';
import type {
  CoupleBucketItem,
  CoupleMilestone,
  CouplePromptAnswer,
  CouplePulse,
  LoveNote,
  TimeCapsule,
} from '../generated/prisma/client.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

const bytes = (b64: string) => Buffer.from(b64, 'base64url');
const b64 = (buf: Uint8Array | null | undefined) =>
  buf ? Buffer.from(buf).toString('base64url') : null;
const toDate = (day: string) => new Date(`${day}T00:00:00.000Z`);
const toDay = (d: Date) => d.toISOString().slice(0, 10);

function toAnswerDto(a: CouplePromptAnswer): DailyAnswerItem {
  return {
    id: a.id,
    promptDate: toDay(a.promptDate),
    promptId: a.promptId,
    authorId: a.authorId,
    ciphertext: b64(a.ciphertext)!,
    cskVersion: a.cskVersion,
    createdAt: a.createdAt.toISOString(),
    updatedAt: a.updatedAt.toISOString(),
  };
}

function toPulseDto(p: CouplePulse): PulseDto {
  return {
    userId: p.userId,
    ciphertext: b64(p.ciphertext)!,
    cskVersion: p.cskVersion,
    updatedAt: p.updatedAt.toISOString(),
  };
}

function toLoveNoteDto(n: LoveNote): LoveNoteDto {
  return {
    id: n.id,
    authorId: n.authorId,
    ciphertext: b64(n.ciphertext)!,
    cskVersion: n.cskVersion,
    createdAt: n.createdAt.toISOString(),
    seenAt: n.seenAt?.toISOString() ?? null,
  };
}

function toMilestoneDto(m: CoupleMilestone): MilestoneDto {
  return {
    id: m.id,
    createdById: m.createdById,
    kind: m.kind,
    targetDate: toDay(m.targetDate),
    recurrence: m.recurrence,
    pinned: m.pinned,
    ciphertext: b64(m.ciphertext)!,
    cskVersion: m.cskVersion,
    createdAt: m.createdAt.toISOString(),
    updatedAt: m.updatedAt.toISOString(),
  };
}

function toBucketDto(b: CoupleBucketItem): BucketDto {
  return {
    id: b.id,
    createdById: b.createdById,
    status: b.status,
    completedAt: b.completedAt?.toISOString() ?? null,
    linkedEntryId: b.linkedEntryId,
    ciphertext: b64(b.ciphertext)!,
    cskVersion: b.cskVersion,
    createdAt: b.createdAt.toISOString(),
    updatedAt: b.updatedAt.toISOString(),
  };
}

/**
 * Pure helper enforcing the server-side reveal gate for Mutual Daily Questions:
 * `partnerAnswer` is ALWAYS withheld (`null`) until `myAnswer` exists.
 */
export function buildDailyQuestionStatus(
  promptDate: string,
  fallbackPromptId: string,
  rows: CouplePromptAnswer[],
  actorId: string,
): DailyQuestionStatus {
  const mine = rows.find((r) => r.authorId === actorId) ?? null;
  const partner = rows.find((r) => r.authorId !== actorId) ?? null;
  const promptId = mine?.promptId ?? partner?.promptId ?? fallbackPromptId;
  const bothAnswered = Boolean(mine && partner);
  return {
    promptDate,
    promptId,
    myAnswer: mine ? toAnswerDto(mine) : null,
    partnerAnswered: Boolean(partner),
    bothAnswered,
    // STRICT SERVER-ENFORCED REVEAL GATE: never return partner ciphertext until caller has answered.
    partnerAnswer: bothAnswered && partner ? toAnswerDto(partner) : null,
  };
}

/**
 * Pure helper enforcing the server-side date gate for Time-Capsule Letters:
 * `ciphertext` and `wrappedDek` are ALWAYS withheld (`null`) while `unlockOn > todayStr`.
 */
export function serializeTimeCapsule(c: TimeCapsule, todayStr: string): TimeCapsuleDto {
  const unlockOn = toDay(c.unlockOn);
  const isUnlocked = unlockOn <= todayStr;
  return {
    id: c.id,
    authorId: c.authorId,
    scope: c.scope,
    coupleSpaceId: c.coupleSpaceId,
    unlockOn,
    isUnlocked,
    openedAt: c.openedAt?.toISOString() ?? null,
    hintCipher: b64(c.hintCipher),
    ciphertext: isUnlocked ? b64(c.ciphertext) : null,
    wrappedDek: isUnlocked ? b64(c.wrappedDek) : null,
    wrapKeyVersion: c.wrapKeyVersion,
    createdAt: c.createdAt.toISOString(),
  };
}

/**
 * Couple rituals, live presence, milestones, bucket list, and time-capsule letters.
 * Every couple-scoped query resolves the caller's active membership directly from the database.
 */
@Injectable()
export class RitualsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  private async activeSpace(userId: string) {
    const member = await this.prisma.coupleMember.findFirst({
      where: { userId, leftAt: null, coupleSpace: { status: 'ACTIVE' } },
      select: { coupleSpace: { select: { id: true, cskVersion: true } } },
    });
    if (!member) throw Errors.noCouple();
    return member.coupleSpace;
  }

  private async optionalActiveSpace(userId: string) {
    const member = await this.prisma.coupleMember.findFirst({
      where: { userId, leftAt: null, coupleSpace: { status: 'ACTIVE' } },
      select: { coupleSpace: { select: { id: true, cskVersion: true } } },
    });
    return member?.coupleSpace ?? null;
  }

  // ---- 1. Mutual Daily Questions -------------------------------------------------------

  async getDailyQuestion(
    actorId: string,
    promptDate: string,
    promptIdOverride?: string,
  ): Promise<DailyQuestionStatus> {
    const space = await this.activeSpace(actorId);
    const rows = await this.prisma.couplePromptAnswer.findMany({
      where: { coupleSpaceId: space.id, promptDate: toDate(promptDate) },
    });
    const fallbackPromptId = promptIdOverride ?? getDailyPrompt(promptDate).id;
    return buildDailyQuestionStatus(promptDate, fallbackPromptId, rows, actorId);
  }

  async submitDailyAnswer(
    actorId: string,
    body: SubmitDailyAnswerRequest,
  ): Promise<DailyQuestionStatus> {
    const space = await this.activeSpace(actorId);
    if (body.cskVersion !== space.cskVersion) throw Errors.staleKeyVersion();

    const date = toDate(body.promptDate);
    const existingMine = await this.prisma.couplePromptAnswer.findUnique({
      where: {
        coupleSpaceId_promptDate_authorId: {
          coupleSpaceId: space.id,
          promptDate: date,
          authorId: actorId,
        },
      },
      select: { id: true },
    });

    await this.prisma.couplePromptAnswer.upsert({
      where: {
        coupleSpaceId_promptDate_authorId: {
          coupleSpaceId: space.id,
          promptDate: date,
          authorId: actorId,
        },
      },
      create: {
        coupleSpaceId: space.id,
        promptDate: date,
        promptId: body.promptId,
        authorId: actorId,
        ciphertext: bytes(body.ciphertext),
        cskVersion: body.cskVersion,
      },
      update: {
        promptId: body.promptId,
        ciphertext: bytes(body.ciphertext),
        cskVersion: body.cskVersion,
      },
    });

    const rows = await this.prisma.couplePromptAnswer.findMany({
      where: { coupleSpaceId: space.id, promptDate: date },
    });
    const status = buildDailyQuestionStatus(body.promptDate, body.promptId, rows, actorId);
    if (!existingMine) {
      await this.notifications.dailyQuestionAnswered(actorId, body.promptDate, status.bothAnswered);
    }
    return status;
  }

  async dailyQuestionHistory(actorId: string, limit = 30): Promise<DailyQuestionHistoryResponse> {
    const space = await this.activeSpace(actorId);
    const rows = await this.prisma.couplePromptAnswer.findMany({
      where: { coupleSpaceId: space.id },
      orderBy: [{ promptDate: 'desc' }, { createdAt: 'asc' }],
      take: limit * 2,
    });
    const byDate = new Map<string, CouplePromptAnswer[]>();
    for (const r of rows) {
      const key = toDay(r.promptDate);
      const list = byDate.get(key) ?? [];
      list.push(r);
      byDate.set(key, list);
    }
    const items: DailyQuestionStatus[] = [];
    for (const [date, list] of byDate.entries()) {
      if (items.length >= limit) break;
      items.push(buildDailyQuestionStatus(date, getDailyPrompt(date).id, list, actorId));
    }
    return { items };
  }

  // ---- 2. Live Mood & Timezone Pulse + Quick Love Notes --------------------------------

  async getPulses(actorId: string): Promise<CouplePulsesResponse> {
    const space = await this.activeSpace(actorId);
    const rows = await this.prisma.couplePulse.findMany({
      where: { coupleSpaceId: space.id },
      orderBy: { updatedAt: 'desc' },
    });
    return { items: rows.map(toPulseDto) };
  }

  async upsertPulse(actorId: string, body: UpsertPulseRequest): Promise<PulseDto> {
    const space = await this.activeSpace(actorId);
    if (body.cskVersion !== space.cskVersion) throw Errors.staleKeyVersion();
    const row = await this.prisma.couplePulse.upsert({
      where: { coupleSpaceId_userId: { coupleSpaceId: space.id, userId: actorId } },
      create: {
        coupleSpaceId: space.id,
        userId: actorId,
        ciphertext: bytes(body.ciphertext),
        cskVersion: body.cskVersion,
      },
      update: {
        ciphertext: bytes(body.ciphertext),
        cskVersion: body.cskVersion,
      },
    });
    return toPulseDto(row);
  }

  async listLoveNotes(actorId: string, limit = 25): Promise<LoveNoteListResponse> {
    const space = await this.activeSpace(actorId);
    const rows = await this.prisma.loveNote.findMany({
      where: { coupleSpaceId: space.id },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
    return { items: rows.map(toLoveNoteDto) };
  }

  async createLoveNote(actorId: string, body: CreateLoveNoteRequest): Promise<LoveNoteDto> {
    const space = await this.activeSpace(actorId);
    if (body.cskVersion !== space.cskVersion) throw Errors.staleKeyVersion();
    const row = await this.prisma.loveNote.create({
      data: {
        id: body.id,
        coupleSpaceId: space.id,
        authorId: actorId,
        ciphertext: bytes(body.ciphertext),
        cskVersion: body.cskVersion,
      },
    });
    await this.notifications.loveNote(actorId, row.id);
    return toLoveNoteDto(row);
  }

  async markLoveNoteSeen(actorId: string, id: string): Promise<LoveNoteDto> {
    const space = await this.activeSpace(actorId);
    const existing = await this.prisma.loveNote.findFirst({
      where: { id, coupleSpaceId: space.id },
    });
    if (!existing) throw Errors.notFound('Love note');
    if (existing.authorId === actorId || existing.seenAt) return toLoveNoteDto(existing);
    const updated = await this.prisma.loveNote.update({
      where: { id },
      data: { seenAt: new Date() },
    });
    return toLoveNoteDto(updated);
  }

  async deleteLoveNote(actorId: string, id: string): Promise<void> {
    const space = await this.activeSpace(actorId);
    const res = await this.prisma.loveNote.deleteMany({
      where: { id, coupleSpaceId: space.id, authorId: actorId },
    });
    if (res.count === 0) throw Errors.notFound('Love note');
  }

  // ---- 3. Milestones & LDR Countdowns --------------------------------------------------

  async listMilestones(actorId: string): Promise<MilestoneListResponse> {
    const space = await this.activeSpace(actorId);
    const rows = await this.prisma.coupleMilestone.findMany({
      where: { coupleSpaceId: space.id },
      orderBy: [{ pinned: 'desc' }, { targetDate: 'asc' }, { createdAt: 'desc' }],
    });
    return { items: rows.map(toMilestoneDto) };
  }

  async createMilestone(actorId: string, body: CreateMilestoneRequest): Promise<MilestoneDto> {
    const space = await this.activeSpace(actorId);
    if (body.cskVersion !== space.cskVersion) throw Errors.staleKeyVersion();
    const row = await this.prisma.$transaction(async (tx) => {
      if (body.pinned) {
        await tx.coupleMilestone.updateMany({
          where: { coupleSpaceId: space.id, pinned: true },
          data: { pinned: false },
        });
      }
      return tx.coupleMilestone.create({
        data: {
          id: body.id,
          coupleSpaceId: space.id,
          createdById: actorId,
          kind: body.kind,
          targetDate: toDate(body.targetDate),
          recurrence: body.recurrence,
          pinned: body.pinned,
          ciphertext: bytes(body.ciphertext),
          cskVersion: body.cskVersion,
        },
      });
    });
    return toMilestoneDto(row);
  }

  async updateMilestone(
    actorId: string,
    id: string,
    body: UpdateMilestoneRequest,
  ): Promise<MilestoneDto> {
    const space = await this.activeSpace(actorId);
    if (body.cskVersion !== undefined && body.cskVersion !== space.cskVersion) {
      throw Errors.staleKeyVersion();
    }
    const existing = await this.prisma.coupleMilestone.findFirst({
      where: { id, coupleSpaceId: space.id },
    });
    if (!existing) throw Errors.notFound('Milestone');

    const row = await this.prisma.$transaction(async (tx) => {
      if (body.pinned === true) {
        await tx.coupleMilestone.updateMany({
          where: { coupleSpaceId: space.id, pinned: true, NOT: { id } },
          data: { pinned: false },
        });
      }
      return tx.coupleMilestone.update({
        where: { id },
        data: {
          ...(body.kind !== undefined ? { kind: body.kind } : {}),
          ...(body.targetDate !== undefined ? { targetDate: toDate(body.targetDate) } : {}),
          ...(body.recurrence !== undefined ? { recurrence: body.recurrence } : {}),
          ...(body.pinned !== undefined ? { pinned: body.pinned } : {}),
          ...(body.ciphertext !== undefined ? { ciphertext: bytes(body.ciphertext) } : {}),
          ...(body.cskVersion !== undefined ? { cskVersion: body.cskVersion } : {}),
        },
      });
    });
    return toMilestoneDto(row);
  }

  async deleteMilestone(actorId: string, id: string): Promise<void> {
    const space = await this.activeSpace(actorId);
    const res = await this.prisma.coupleMilestone.deleteMany({
      where: { id, coupleSpaceId: space.id },
    });
    if (res.count === 0) throw Errors.notFound('Milestone');
  }

  // ---- 4. Shared Bucket List -----------------------------------------------------------

  async listBucket(actorId: string): Promise<BucketListResponse> {
    const space = await this.activeSpace(actorId);
    const rows = await this.prisma.coupleBucketItem.findMany({
      where: { coupleSpaceId: space.id },
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
    });
    return { items: rows.map(toBucketDto) };
  }

  async createBucketItem(actorId: string, body: CreateBucketItemRequest): Promise<BucketDto> {
    const space = await this.activeSpace(actorId);
    if (body.cskVersion !== space.cskVersion) throw Errors.staleKeyVersion();
    const row = await this.prisma.coupleBucketItem.create({
      data: {
        id: body.id,
        coupleSpaceId: space.id,
        createdById: actorId,
        ciphertext: bytes(body.ciphertext),
        cskVersion: body.cskVersion,
      },
    });
    return toBucketDto(row);
  }

  async updateBucketItem(
    actorId: string,
    id: string,
    body: UpdateBucketItemRequest,
  ): Promise<BucketDto> {
    const space = await this.activeSpace(actorId);
    if (body.cskVersion !== undefined && body.cskVersion !== space.cskVersion) {
      throw Errors.staleKeyVersion();
    }
    const existing = await this.prisma.coupleBucketItem.findFirst({
      where: { id, coupleSpaceId: space.id },
    });
    if (!existing) throw Errors.notFound('Bucket item');

    const statusUpdate =
      body.status !== undefined
        ? {
            status: body.status,
            completedAt: body.status === 'DONE' ? (existing.completedAt ?? new Date()) : null,
          }
        : {};

    const row = await this.prisma.coupleBucketItem.update({
      where: { id },
      data: {
        ...statusUpdate,
        ...(body.linkedEntryId !== undefined ? { linkedEntryId: body.linkedEntryId } : {}),
        ...(body.ciphertext !== undefined ? { ciphertext: bytes(body.ciphertext) } : {}),
        ...(body.cskVersion !== undefined ? { cskVersion: body.cskVersion } : {}),
      },
    });
    return toBucketDto(row);
  }

  async deleteBucketItem(actorId: string, id: string): Promise<void> {
    const space = await this.activeSpace(actorId);
    const res = await this.prisma.coupleBucketItem.deleteMany({
      where: { id, coupleSpaceId: space.id },
    });
    if (res.count === 0) throw Errors.notFound('Bucket item');
  }

  // ---- 5. Time-Capsule Letters (Server-Enforced Unlock Date + E2EE) --------------------

  async listCapsules(
    actorId: string,
    todayStr = new Date().toISOString().slice(0, 10),
  ): Promise<TimeCapsuleListResponse> {
    const space = await this.optionalActiveSpace(actorId);
    const rows = await this.prisma.timeCapsule.findMany({
      where: space
        ? {
            OR: [
              { authorId: actorId, scope: 'PERSONAL' },
              { scope: 'SHARED', coupleSpaceId: space.id },
            ],
          }
        : { authorId: actorId, scope: 'PERSONAL' },
      orderBy: [{ unlockOn: 'asc' }, { createdAt: 'desc' }],
    });
    return { items: rows.map((c) => serializeTimeCapsule(c, todayStr)) };
  }

  async createCapsule(
    actorId: string,
    body: CreateTimeCapsuleRequest,
    todayStr = new Date().toISOString().slice(0, 10),
  ): Promise<TimeCapsuleDto> {
    const keys = await this.prisma.userKeys.findUnique({
      where: { userId: actorId },
      select: { umkVersion: true },
    });
    if (!keys) throw Errors.keysNotSet();

    if (body.scope === 'SHARED') {
      const space = await this.activeSpace(actorId);
      if (space.id !== body.coupleSpaceId) throw Errors.noCouple();
      if (body.wrapKeyVersion !== space.cskVersion) throw Errors.staleKeyVersion();
    }

    const row = await this.prisma.timeCapsule.create({
      data: {
        id: body.id,
        authorId: actorId,
        scope: body.scope,
        coupleSpaceId: body.scope === 'SHARED' ? body.coupleSpaceId! : null,
        unlockOn: toDate(body.unlockOn),
        hintCipher: body.hintCipher ? bytes(body.hintCipher) : null,
        ciphertext: bytes(body.ciphertext),
        wrappedDek: bytes(body.wrappedDek),
        wrapKeyVersion: body.wrapKeyVersion,
      },
    });
    if (body.scope === 'SHARED') {
      await this.notifications.timeCapsule(actorId, row.id);
    }
    return serializeTimeCapsule(row, todayStr);
  }

  async openCapsule(
    actorId: string,
    id: string,
    todayStr = new Date().toISOString().slice(0, 10),
  ): Promise<TimeCapsuleDto> {
    const space = await this.optionalActiveSpace(actorId);
    const capsule = await this.prisma.timeCapsule.findFirst({
      where: {
        id,
        OR: [
          { authorId: actorId, scope: 'PERSONAL' },
          ...(space ? [{ scope: 'SHARED' as const, coupleSpaceId: space.id }] : []),
        ],
      },
    });
    if (!capsule) throw Errors.notFound('Time capsule');
    if (toDay(capsule.unlockOn) > todayStr) {
      throw Errors.invalidState('This time capsule is still sealed until its unlock date');
    }
    const updated = capsule.openedAt
      ? capsule
      : await this.prisma.timeCapsule.update({
          where: { id },
          data: { openedAt: new Date() },
        });
    return serializeTimeCapsule(updated, todayStr);
  }

  async deleteCapsule(actorId: string, id: string): Promise<void> {
    const res = await this.prisma.timeCapsule.deleteMany({
      where: { id, authorId: actorId },
    });
    if (res.count === 0) throw Errors.notFound('Time capsule');
  }
}
