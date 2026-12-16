import assert from 'node:assert/strict';
import test from 'node:test';

import {
  buildWidgetDeepLink,
  buildWidgetSnapshot,
  computeDaysTogether,
  DEFAULT_WIDGET_PREFERENCES,
  WIDGET_SCHEMA_VERSION,
} from './widgets.js';

test('computeDaysTogether counts first day as day 1 and handles invalid/future dates', () => {
  assert.equal(computeDaysTogether('2026-12-15', '2026-12-15'), 1);
  assert.equal(computeDaysTogether('2025-12-15', '2026-12-15'), 366);
  assert.equal(computeDaysTogether('2027-01-01', '2026-12-15'), null);
  assert.equal(computeDaysTogether(null, '2026-12-15'), null);
});

test('buildWidgetSnapshot computes days, countdown, local time, and unblurred content', () => {
  const snap = buildWidgetSnapshot({
    nowMs: Date.UTC(2026, 11, 15, 10, 30, 0),
    todayIso: '2026-12-15',
    locale: 'en-US',
    preferences: { ...DEFAULT_WIDGET_PREFERENCES, privacyBlur: false, theme: 'warm' },
    myName: 'Linh',
    partnerName: 'Minh',
    coupleTitle: 'Linh & Minh',
    startDate: '2025-12-15',
    milestones: [
      {
        id: 'm1',
        title: 'Tokyo reunion',
        kind: 'REUNION',
        targetDate: '2026-12-29',
        recurrence: 'NONE',
        pinned: true,
      },
    ],
    partnerPulse: {
      mood: 'great',
      note: 'Landing at Haneda soon!',
      tzOffsetMinutes: 540,
      updatedAt: '2026-12-15T10:00:00.000Z',
    },
    latestPhoto: {
      entryId: 'entry-1',
      photoUri: 'file:///cache/photo.jpg',
      authorName: 'Minh',
      occurredOn: '2026-12-14',
      caption: 'Evening ramen by the river',
    },
    dailyPrompt: {
      promptDate: '2026-12-15',
      promptId: 'q-1',
      promptText: 'What tiny moment made you smile today?',
      myAnswerText: 'Hearing your voice memo on the train',
      partnerAnswered: true,
      bothAnswered: true,
      partnerAnswerText: 'Seeing snow on the platform',
    },
  });

  assert.equal(snap.schemaVersion, WIDGET_SCHEMA_VERSION);
  assert.equal(snap.paired, true);
  assert.equal(snap.privacyBlur, false);
  assert.equal(snap.couple.daysTogether, 366);
  assert.equal(snap.countdown?.daysDelta, 14);
  assert.equal(snap.countdown?.title, 'Tokyo reunion');
  assert.equal(snap.partnerStatus?.note, 'Landing at Haneda soon!');
  assert.equal(snap.partnerStatus?.noteRedacted, false);
  assert.ok(snap.partnerStatus?.localTime);
  assert.equal(snap.latestPhoto?.caption, 'Evening ramen by the river');
  assert.equal(snap.latestPhoto?.blurred, false);
  assert.equal(snap.dailyPrompt?.state, 'revealed');
  assert.equal(snap.dailyPrompt?.partnerAnswerPreview, 'Seeing snow on the platform');
  assert.equal(snap.dailyPrompt?.answersRedacted, false);
});

test('buildWidgetSnapshot enforces Privacy Blur redaction while keeping safe counters visible', () => {
  const snap = buildWidgetSnapshot({
    nowMs: Date.UTC(2026, 11, 15, 10, 30, 0),
    todayIso: '2026-12-15',
    locale: 'en-US',
    preferences: { ...DEFAULT_WIDGET_PREFERENCES, privacyBlur: true, theme: 'dark' },
    myName: 'Linh',
    partnerName: 'Minh',
    startDate: '2025-12-15',
    milestones: [
      {
        id: 'm1',
        title: 'Tokyo reunion',
        kind: 'REUNION',
        targetDate: '2026-12-29',
        recurrence: 'NONE',
        pinned: true,
      },
    ],
    partnerPulse: {
      mood: 'great',
      note: 'Secret love note',
      tzOffsetMinutes: 540,
      updatedAt: '2026-12-15T10:00:00.000Z',
    },
    latestPhoto: {
      entryId: 'entry-1',
      photoUri: 'file:///cache/photo.jpg',
      authorName: 'Minh',
      occurredOn: '2026-12-14',
      caption: 'Private date night',
    },
    dailyPrompt: {
      promptDate: '2026-12-15',
      promptId: 'q-1',
      promptText: 'What tiny moment made you smile today?',
      myAnswerText: 'My private answer',
      partnerAnswered: true,
      bothAnswered: true,
      partnerAnswerText: 'Partner private answer',
    },
  });

  // Safe counters remain visible
  assert.equal(snap.couple.daysTogether, 366);
  assert.equal(snap.countdown?.daysDelta, 14);
  assert.equal(snap.partnerStatus?.moodEmoji, '🥰');
  assert.ok(snap.partnerStatus?.localTime);
  assert.equal(snap.dailyPrompt?.state, 'revealed');

  // Personal content is redacted
  assert.equal(snap.partnerStatus?.note, null);
  assert.equal(snap.partnerStatus?.noteRedacted, true);
  assert.equal(snap.latestPhoto?.caption, null);
  assert.equal(snap.latestPhoto?.captionRedacted, true);
  assert.equal(snap.latestPhoto?.blurred, true);
  assert.equal(snap.dailyPrompt?.myAnswerPreview, null);
  assert.equal(snap.dailyPrompt?.partnerAnswerPreview, null);
  assert.equal(snap.dailyPrompt?.answersRedacted, true);
});

test('buildWidgetDeepLink generates canonical routes for all 5 widget kinds', () => {
  assert.equal(buildWidgetDeepLink({ kind: 'days_countdown' }), 'limy://space?tab=countdowns');
  assert.equal(buildWidgetDeepLink({ kind: 'partner_status' }), 'limy://space?tab=countdowns');
  assert.equal(
    buildWidgetDeepLink({ kind: 'photo_frame', entryId: 'e-42' }),
    'limy://diary/entry/e-42',
  );
  assert.equal(buildWidgetDeepLink({ kind: 'photo_frame' }), 'limy://diary/write?scope=SHARED');
  assert.equal(buildWidgetDeepLink({ kind: 'daily_prompt' }), 'limy://');
  assert.equal(
    buildWidgetDeepLink({ kind: 'quick_tap', mood: 'great', note: 'Miss you' }),
    'limy://widget-action?mood=great&note=Miss%20you',
  );
});
