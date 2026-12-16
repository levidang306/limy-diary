import { z } from 'zod';

import {
  computeCountdownDays,
  formatPartnerLocalTime,
  milestoneKindSchema,
  type MilestoneKind,
  type MilestoneRecurrence,
} from './rituals.js';

export const WIDGET_SCHEMA_VERSION = 1 as const;
export const WIDGET_APP_GROUP_ID = 'group.app.limy' as const;
export const WIDGET_SNAPSHOT_KEY = 'limy.widget.snapshot.v1' as const;

export const widgetKindSchema = z.enum([
  'days_countdown',
  'partner_status',
  'photo_frame',
  'daily_prompt',
  'quick_tap',
]);
export type WidgetKind = z.infer<typeof widgetKindSchema>;

export const widgetSizeSchema = z.enum([
  'small',
  'medium',
  'large',
  'lock_circular',
  'lock_rectangular',
]);
export type WidgetSize = z.infer<typeof widgetSizeSchema>;

export const widgetThemeSchema = z.enum(['warm', 'dark', 'photo']);
export type WidgetTheme = z.infer<typeof widgetThemeSchema>;

export const widgetQuickActionSchema = z.object({
  id: z.string().min(1).max(32),
  mood: z.enum(['great', 'good', 'okay', 'low', 'bad']),
  emoji: z.string().min(1).max(8),
  label: z.string().min(1).max(28),
  note: z.string().min(1).max(120),
});
export type WidgetQuickAction = z.infer<typeof widgetQuickActionSchema>;

export const widgetPreferencesSchema = z.object({
  privacyBlur: z.boolean(),
  theme: widgetThemeSchema,
  pinnedMilestoneId: z.string().nullable(),
  enabledKinds: z.array(widgetKindSchema).min(1),
  quickActions: z.array(widgetQuickActionSchema).min(1).max(4),
});
export type WidgetPreferences = z.infer<typeof widgetPreferencesSchema>;

export const widgetPromptStateSchema = z.enum(['unanswered', 'waiting_partner', 'revealed']);
export type WidgetPromptState = z.infer<typeof widgetPromptStateSchema>;

export const widgetSnapshotSchema = z.object({
  schemaVersion: z.literal(WIDGET_SCHEMA_VERSION),
  updatedAt: z.string(),
  paired: z.boolean(),
  privacyBlur: z.boolean(),
  theme: widgetThemeSchema,
  couple: z.object({
    title: z.string(),
    myName: z.string(),
    myInitial: z.string(),
    partnerName: z.string().nullable(),
    partnerInitial: z.string().nullable(),
    startDate: z.string().nullable(),
    daysTogether: z.number().int().positive().nullable(),
  }),
  countdown: z
    .object({
      id: z.string(),
      title: z.string(),
      kind: milestoneKindSchema,
      targetDate: z.string(),
      daysDelta: z.number().int(),
      isToday: z.boolean(),
    })
    .nullable(),
  partnerStatus: z
    .object({
      mood: z.enum(['great', 'good', 'okay', 'low', 'bad']),
      moodEmoji: z.string(),
      note: z.string().nullable(),
      noteRedacted: z.boolean(),
      localTime: z.string().nullable(),
      tzOffsetMinutes: z.number().int().nullable(),
      updatedAt: z.string(),
    })
    .nullable(),
  latestPhoto: z
    .object({
      entryId: z.string(),
      photoUri: z.string().nullable(),
      authorName: z.string(),
      occurredOn: z.string(),
      caption: z.string().nullable(),
      captionRedacted: z.boolean(),
      blurred: z.boolean(),
    })
    .nullable(),
  dailyPrompt: z
    .object({
      promptDate: z.string(),
      promptId: z.string(),
      promptText: z.string(),
      state: widgetPromptStateSchema,
      myAnswerPreview: z.string().nullable(),
      partnerAnswerPreview: z.string().nullable(),
      answersRedacted: z.boolean(),
    })
    .nullable(),
  quickActions: z.array(widgetQuickActionSchema).min(1).max(4),
});
export type WidgetSnapshot = z.infer<typeof widgetSnapshotSchema>;

export const DEFAULT_QUICK_ACTIONS: WidgetQuickAction[] = [
  {
    id: 'love',
    mood: 'great',
    emoji: '🥰',
    label: 'Loved',
    note: 'Thinking of you right now',
  },
  {
    id: 'hug',
    mood: 'good',
    emoji: '🤗',
    label: 'Warm hug',
    note: 'Sending you a big hug',
  },
  {
    id: 'calm',
    mood: 'okay',
    emoji: '☕',
    label: 'Coffee break',
    note: 'Taking a quiet breather — miss you',
  },
  {
    id: 'miss',
    mood: 'low',
    emoji: '💌',
    label: 'Miss you',
    note: 'Counting down until we meet again',
  },
];

export const DEFAULT_WIDGET_PREFERENCES: WidgetPreferences = {
  privacyBlur: false,
  theme: 'warm',
  pinnedMilestoneId: null,
  enabledKinds: ['days_countdown', 'partner_status', 'photo_frame', 'daily_prompt', 'quick_tap'],
  quickActions: DEFAULT_QUICK_ACTIONS,
};

const MOOD_EMOJIS: Record<'great' | 'good' | 'okay' | 'low' | 'bad', string> = {
  great: '🥰',
  good: '😊',
  okay: '😌',
  low: '😔',
  bad: '😢',
};

function firstInitial(name?: string | null): string {
  const trimmed = (name ?? '').trim();
  if (!trimmed) return '?';
  return Array.from(trimmed)[0]?.toUpperCase() ?? '?';
}

function truncateText(text: string | null | undefined, max: number): string | null {
  if (!text) return null;
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return null;
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean;
}

/** Whole days since the couple got together (counting day 1 as the start date). */
export function computeDaysTogether(startDate: string | null | undefined, todayIso: string): number | null {
  if (!startDate) return null;
  const [sy, sm, sd] = startDate.split('-').map(Number);
  const [ty, tm, td] = todayIso.split('-').map(Number);
  if (!sy || !sm || !sd || !ty || !tm || !td) return null;
  const startUtc = Date.UTC(sy, sm - 1, sd);
  const todayUtc = Date.UTC(ty, tm - 1, td);
  const days = Math.round((todayUtc - startUtc) / 86_400_000) + 1;
  return days > 0 ? days : null;
}

export interface BuildWidgetSnapshotInput {
  nowMs?: number;
  todayIso: string;
  locale?: string;
  preferences: WidgetPreferences;
  myName: string;
  partnerName: string | null;
  coupleTitle?: string | null;
  startDate?: string | null;
  milestones?: Array<{
    id: string;
    title: string;
    kind: MilestoneKind;
    targetDate: string;
    recurrence: MilestoneRecurrence;
    pinned: boolean;
  }>;
  partnerPulse?: {
    mood: 'great' | 'good' | 'okay' | 'low' | 'bad';
    note?: string | null;
    tzOffsetMinutes?: number | null;
    updatedAt: string;
  } | null;
  latestLoveNote?: {
    text: string;
    createdAt: string;
  } | null;
  latestPhoto?: {
    entryId: string;
    photoUri: string | null;
    authorName: string;
    occurredOn: string;
    caption?: string | null;
  } | null;
  dailyPrompt?: {
    promptDate: string;
    promptId: string;
    promptText: string;
    myAnswerText?: string | null;
    partnerAnswered: boolean;
    bothAnswered: boolean;
    partnerAnswerText?: string | null;
  } | null;
}

/**
 * Pure builder producing a validated, privacy-aware WidgetSnapshot.
 * Zero encryption keys or raw ciphertext ever enter the snapshot.
 */
export function buildWidgetSnapshot(input: BuildWidgetSnapshotInput): WidgetSnapshot {
  const nowMs = input.nowMs ?? Date.now();
  const locale = input.locale ?? 'en';
  const prefs = input.preferences;
  const privacyBlur = prefs.privacyBlur;
  const paired = !!input.partnerName;

  const daysTogether = computeDaysTogether(input.startDate, input.todayIso);

  const selectedMilestone =
    (prefs.pinnedMilestoneId
      ? input.milestones?.find((m) => m.id === prefs.pinnedMilestoneId)
      : null) ??
    input.milestones?.find((m) => m.pinned) ??
    input.milestones?.[0] ??
    null;

  const countdown = selectedMilestone
    ? (() => {
        const computed = computeCountdownDays(
          selectedMilestone.targetDate,
          selectedMilestone.recurrence,
          input.todayIso,
        );
        return {
          id: selectedMilestone.id,
          title: selectedMilestone.title,
          kind: selectedMilestone.kind,
          targetDate: selectedMilestone.targetDate,
          daysDelta: computed.daysDelta,
          isToday: computed.isToday,
        };
      })()
    : null;

  const rawNote = input.latestLoveNote?.text || input.partnerPulse?.note || null;
  const cleanNote = truncateText(rawNote, 96);
  const partnerStatus = input.partnerPulse
    ? {
        mood: input.partnerPulse.mood,
        moodEmoji: MOOD_EMOJIS[input.partnerPulse.mood],
        note: privacyBlur ? null : cleanNote,
        noteRedacted: privacyBlur && !!cleanNote,
        localTime:
          typeof input.partnerPulse.tzOffsetMinutes === 'number'
            ? formatPartnerLocalTime(input.partnerPulse.tzOffsetMinutes, nowMs, locale)
            : null,
        tzOffsetMinutes: input.partnerPulse.tzOffsetMinutes ?? null,
        updatedAt: input.latestLoveNote?.createdAt ?? input.partnerPulse.updatedAt,
      }
    : input.latestLoveNote
      ? {
          mood: 'great' as const,
          moodEmoji: MOOD_EMOJIS.great,
          note: privacyBlur ? null : cleanNote,
          noteRedacted: privacyBlur && !!cleanNote,
          localTime: null,
          tzOffsetMinutes: null,
          updatedAt: input.latestLoveNote.createdAt,
        }
      : null;

  const rawCaption = truncateText(input.latestPhoto?.caption, 72);
  const latestPhoto = input.latestPhoto
    ? {
        entryId: input.latestPhoto.entryId,
        photoUri: input.latestPhoto.photoUri,
        authorName: input.latestPhoto.authorName,
        occurredOn: input.latestPhoto.occurredOn,
        caption: privacyBlur ? null : rawCaption,
        captionRedacted: privacyBlur && !!rawCaption,
        blurred: privacyBlur,
      }
    : null;

  const dailyPrompt = input.dailyPrompt
    ? (() => {
        const state: WidgetPromptState = input.dailyPrompt.bothAnswered
          ? 'revealed'
          : input.dailyPrompt.myAnswerText
            ? 'waiting_partner'
            : 'unanswered';
        const myPrev = truncateText(input.dailyPrompt.myAnswerText, 72);
        const partnerPrev = input.dailyPrompt.bothAnswered
          ? truncateText(input.dailyPrompt.partnerAnswerText, 72)
          : null;
        return {
          promptDate: input.dailyPrompt.promptDate,
          promptId: input.dailyPrompt.promptId,
          promptText: input.dailyPrompt.promptText,
          state,
          myAnswerPreview: privacyBlur ? null : myPrev,
          partnerAnswerPreview: privacyBlur ? null : partnerPrev,
          answersRedacted: privacyBlur && (!!myPrev || !!partnerPrev),
        };
      })()
    : null;

  const title =
    input.coupleTitle?.trim() ||
    (input.partnerName ? `${input.myName} & ${input.partnerName}` : input.myName || 'Limy');

  return widgetSnapshotSchema.parse({
    schemaVersion: WIDGET_SCHEMA_VERSION,
    updatedAt: new Date(nowMs).toISOString(),
    paired,
    privacyBlur,
    theme: prefs.theme,
    couple: {
      title,
      myName: input.myName || 'You',
      myInitial: firstInitial(input.myName),
      partnerName: input.partnerName,
      partnerInitial: input.partnerName ? firstInitial(input.partnerName) : null,
      startDate: input.startDate ?? null,
      daysTogether,
    },
    countdown,
    partnerStatus,
    latestPhoto,
    dailyPrompt,
    quickActions: prefs.quickActions.slice(0, 4),
  });
}

export type WidgetDeepLinkTarget =
  | { kind: 'days_countdown' }
  | { kind: 'partner_status' }
  | { kind: 'photo_frame'; entryId?: string | null }
  | { kind: 'daily_prompt' }
  | { kind: 'quick_tap'; mood: WidgetQuickAction['mood']; note: string };

/** Build a canonical `limy://` or relative app deep link for widget taps. */
export function buildWidgetDeepLink(target: WidgetDeepLinkTarget, scheme = 'limy://'): string {
  const prefix = scheme.endsWith('://') || scheme.endsWith('/') ? scheme : `${scheme}/`;
  switch (target.kind) {
    case 'days_countdown':
      return `${prefix}space?tab=countdowns`;
    case 'partner_status':
      return `${prefix}space?tab=countdowns`;
    case 'photo_frame':
      return target.entryId
        ? `${prefix}diary/entry/${encodeURIComponent(target.entryId)}`
        : `${prefix}diary/write?scope=SHARED`;
    case 'daily_prompt':
      return `${prefix}`;
    case 'quick_tap': {
      return `${prefix}widget-action?mood=${encodeURIComponent(target.mood)}&note=${encodeURIComponent(target.note)}`;
    }
  }
}
