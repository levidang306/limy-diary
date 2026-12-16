import { describe, expect, it } from 'vitest';

import {
  computeCountdownDays,
  createBucketItemRequestSchema,
  createLoveNoteRequestSchema,
  createMilestoneRequestSchema,
  createTimeCapsuleRequestSchema,
  dailyQuestionStatusSchema,
  formatPartnerLocalTime,
  submitDailyAnswerRequestSchema,
  upsertPerspectiveRequestSchema,
  upsertPulseRequestSchema,
} from './index.js';

const VALID_UUID = '11111111-1111-4111-8111-111111111111';
const VALID_UUID_2 = '22222222-2222-4222-8222-222222222222';
const VALID_CIPHER = 'A'.repeat(96);
const VALID_WRAPPED_KEY = 'B'.repeat(98);

describe('rituals pure helpers', () => {
  it('computeCountdownDays computes exact future, today, and past ONCE deltas', () => {
    expect(computeCountdownDays('2026-12-25', 'ONCE', '2026-12-15')).toEqual({
      daysDelta: 10,
      nextDate: '2026-12-25',
      isToday: false,
      isPast: false,
    });
    expect(computeCountdownDays('2026-12-15', 'ONCE', '2026-12-15')).toEqual({
      daysDelta: 0,
      nextDate: '2026-12-15',
      isToday: true,
      isPast: false,
    });
    expect(computeCountdownDays('2026-12-10', 'ONCE', '2026-12-15')).toEqual({
      daysDelta: -5,
      nextDate: '2026-12-10',
      isToday: false,
      isPast: true,
    });
  });

  it('computeCountdownDays rolls YEARLY milestones forward when date already passed this year', () => {
    const rolled = computeCountdownDays('2022-02-14', 'YEARLY', '2026-12-15');
    expect(rolled.nextDate).toBe('2027-02-14');
    expect(rolled.daysDelta).toBe(61);
    expect(rolled.isToday).toBe(false);
    expect(rolled.isPast).toBe(false);

    const sameDay = computeCountdownDays('2020-12-15', 'YEARLY', '2026-12-15');
    expect(sameDay.nextDate).toBe('2026-12-15');
    expect(sameDay.daysDelta).toBe(0);
    expect(sameDay.isToday).toBe(true);
  });

  it('formatPartnerLocalTime formats UTC offsets cleanly for EN (12h) and VI (24h)', () => {
    // 2026-12-15T14:30:00Z
    const baseMs = Date.UTC(2026, 11, 15, 14, 30, 0);
    // UTC+7 (Vietnam) => 21:30
    expect(formatPartnerLocalTime(420, baseMs, 'en')).toBe('9:30 PM');
    expect(formatPartnerLocalTime(420, baseMs, 'vi')).toBe('21:30');
    // UTC-8 (PST) => 06:30
    expect(formatPartnerLocalTime(-480, baseMs, 'en')).toBe('6:30 AM');
    expect(formatPartnerLocalTime(-480, baseMs, 'vi-VN')).toBe('06:30');
    // UTC+0 midnight check
    const midnightMs = Date.UTC(2026, 11, 15, 0, 5, 0);
    expect(formatPartnerLocalTime(0, midnightMs, 'en')).toBe('12:05 AM');
    expect(formatPartnerLocalTime(0, midnightMs, 'vi')).toBe('00:05');
  });
});

describe('rituals & perspective contract validation', () => {
  it('validates daily question submissions and rejects extra fields or bad ciphertext', () => {
    expect(
      submitDailyAnswerRequestSchema.safeParse({
        promptDate: '2026-12-15',
        promptId: 'prompt-ldr-01',
        ciphertext: VALID_CIPHER,
        cskVersion: 1,
      }).success,
    ).toBe(true);

    expect(
      submitDailyAnswerRequestSchema.safeParse({
        promptDate: '2026-12-15',
        promptId: 'prompt-ldr-01',
        ciphertext: 'short',
        cskVersion: 1,
      }).success,
    ).toBe(false);

    expect(
      submitDailyAnswerRequestSchema.safeParse({
        promptDate: '2026-12-15',
        promptId: 'prompt-ldr-01',
        ciphertext: VALID_CIPHER,
        cskVersion: 1,
        extra: 'nope',
      }).success,
    ).toBe(false);
  });

  it('validates daily question reveal-gate response shape', () => {
    const parsed = dailyQuestionStatusSchema.safeParse({
      promptDate: '2026-12-15',
      promptId: 'prompt-daily-01',
      myAnswer: null,
      partnerAnswered: true,
      bothAnswered: false,
      partnerAnswer: null,
    });
    expect(parsed.success).toBe(true);
  });

  it('validates pulse, love note, milestone, bucket item, and perspective schemas', () => {
    expect(
      upsertPulseRequestSchema.safeParse({ ciphertext: VALID_CIPHER, cskVersion: 1 }).success,
    ).toBe(true);
    expect(
      createLoveNoteRequestSchema.safeParse({
        id: VALID_UUID,
        ciphertext: VALID_CIPHER,
        cskVersion: 1,
      }).success,
    ).toBe(true);
    expect(
      createMilestoneRequestSchema.safeParse({
        id: VALID_UUID,
        kind: 'REUNION',
        targetDate: '2027-01-20',
        recurrence: 'ONCE',
        pinned: true,
        ciphertext: VALID_CIPHER,
        cskVersion: 1,
      }).success,
    ).toBe(true);
    expect(
      createBucketItemRequestSchema.safeParse({
        id: VALID_UUID,
        ciphertext: VALID_CIPHER,
        cskVersion: 1,
      }).success,
    ).toBe(true);
    expect(
      upsertPerspectiveRequestSchema.safeParse({
        ciphertext: VALID_CIPHER,
      }).success,
    ).toBe(true);
  });

  it('enforces scope/coupleSpaceId consistency on time capsules', () => {
    expect(
      createTimeCapsuleRequestSchema.safeParse({
        id: VALID_UUID,
        scope: 'SHARED',
        coupleSpaceId: VALID_UUID_2,
        unlockOn: '2027-06-01',
        ciphertext: VALID_CIPHER,
        wrappedDek: VALID_WRAPPED_KEY,
        wrapKeyVersion: 1,
      }).success,
    ).toBe(true);

    // SHARED without coupleSpaceId must fail
    expect(
      createTimeCapsuleRequestSchema.safeParse({
        id: VALID_UUID,
        scope: 'SHARED',
        unlockOn: '2027-06-01',
        ciphertext: VALID_CIPHER,
        wrappedDek: VALID_WRAPPED_KEY,
        wrapKeyVersion: 1,
      }).success,
    ).toBe(false);

    // PERSONAL with coupleSpaceId must fail
    expect(
      createTimeCapsuleRequestSchema.safeParse({
        id: VALID_UUID,
        scope: 'PERSONAL',
        coupleSpaceId: VALID_UUID_2,
        unlockOn: '2027-06-01',
        ciphertext: VALID_CIPHER,
        wrappedDek: VALID_WRAPPED_KEY,
        wrapKeyVersion: 1,
      }).success,
    ).toBe(false);
  });
});
