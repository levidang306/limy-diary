import { describe, expect, it } from 'vitest';

import { buildDailyQuestionStatus, serializeTimeCapsule } from './rituals.service.js';

const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';
const SPACE_ID = '33333333-3333-4333-8333-333333333333';

describe('rituals server-side privacy & unlock gates', () => {
  it('withholds partner daily-question ciphertext until the requesting partner answers', () => {
    const partnerRow = {
      id: '44444444-4444-4444-8444-444444444444',
      coupleSpaceId: SPACE_ID,
      promptDate: new Date('2026-12-15T00:00:00.000Z'),
      promptId: 'prompt-ldr-01',
      authorId: USER_B,
      ciphertext: Buffer.from('secret-partner-ciphertext'),
      cskVersion: 1,
      createdAt: new Date('2026-12-15T09:00:00.000Z'),
      updatedAt: new Date('2026-12-15T09:00:00.000Z'),
    };

    const beforeMine = buildDailyQuestionStatus('2026-12-15', 'prompt-daily-01', [partnerRow], USER_A);
    expect(beforeMine.promptId).toBe('prompt-ldr-01');
    expect(beforeMine.myAnswer).toBeNull();
    expect(beforeMine.partnerAnswered).toBe(true);
    expect(beforeMine.bothAnswered).toBe(false);
    // Critical gate: partner ciphertext MUST NOT leak before USER_A replies.
    expect(beforeMine.partnerAnswer).toBeNull();

    const myRow = {
      id: '55555555-5555-4555-8555-555555555555',
      coupleSpaceId: SPACE_ID,
      promptDate: new Date('2026-12-15T00:00:00.000Z'),
      promptId: 'prompt-ldr-01',
      authorId: USER_A,
      ciphertext: Buffer.from('my-ciphertext'),
      cskVersion: 1,
      createdAt: new Date('2026-12-15T10:00:00.000Z'),
      updatedAt: new Date('2026-12-15T10:00:00.000Z'),
    };

    const afterMine = buildDailyQuestionStatus(
      '2026-12-15',
      'prompt-daily-01',
      [partnerRow, myRow],
      USER_A,
    );
    expect(afterMine.bothAnswered).toBe(true);
    expect(afterMine.myAnswer?.authorId).toBe(USER_A);
    expect(afterMine.partnerAnswer?.authorId).toBe(USER_B);
    expect(afterMine.partnerAnswer?.ciphertext).toBe(
      Buffer.from('secret-partner-ciphertext').toString('base64url'),
    );
  });

  it('withholds time-capsule ciphertext and wrappedDek until unlockOn <= today', () => {
    const capsule = {
      id: '66666666-6666-4666-8666-666666666666',
      authorId: USER_A,
      scope: 'SHARED' as const,
      coupleSpaceId: SPACE_ID,
      unlockOn: new Date('2027-02-14T00:00:00.000Z'),
      openedAt: null,
      hintCipher: Buffer.from('encrypted-cover-hint'),
      ciphertext: Buffer.from('encrypted-future-letter'),
      wrappedDek: Buffer.from('wrapped-capsule-dek'),
      wrapKeyVersion: 1,
      createdAt: new Date('2026-12-15T10:00:00.000Z'),
    };

    const locked = serializeTimeCapsule(capsule, '2027-02-13');
    expect(locked.isUnlocked).toBe(false);
    expect(locked.hintCipher).not.toBeNull();
    // Critical gate: letter body & DEK are null before unlock date.
    expect(locked.ciphertext).toBeNull();
    expect(locked.wrappedDek).toBeNull();

    const unlocked = serializeTimeCapsule(capsule, '2027-02-14');
    expect(unlocked.isUnlocked).toBe(true);
    expect(unlocked.ciphertext).toBe(Buffer.from('encrypted-future-letter').toString('base64url'));
    expect(unlocked.wrappedDek).toBe(Buffer.from('wrapped-capsule-dek').toString('base64url'));
  });
});
