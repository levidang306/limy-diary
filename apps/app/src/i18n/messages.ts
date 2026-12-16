import type { Plural } from './core';
import enAuth from './en/auth';
import enCommon from './en/common';
import enDiary from './en/diary';
import enErrors from './en/errors';
import enMemories from './en/memories';
import enRituals from './en/rituals';
import enSettings from './en/settings';
import enWidgets from './en/widgets';
import enDating from './en/dating';
import viAuth from './vi/auth';
import viCommon from './vi/common';
import viDiary from './vi/diary';
import viErrors from './vi/errors';
import viMemories from './vi/memories';
import viRituals from './vi/rituals';
import viSettings from './vi/settings';
import viWidgets from './vi/widgets';
import viDating from './vi/dating';

/**
 * Namespaces: common (shared words, nav), errors (API error codes), auth (sign-in, onboarding,
 * unlock, join), diary (write/read/calendar/social), memories (timeline, book, film), rituals
 * (daily questions, mood pulse, love notes, countdowns, bucket list, time capsules, voice, avatars),
 * settings (profile, couple, devices, report, delete, home), dating (spots, plans, handbook, billing).
 */
export const en = {
  common: enCommon,
  errors: enErrors,
  auth: enAuth,
  diary: enDiary,
  memories: enMemories,
  rituals: enRituals,
  settings: enSettings,
  widgets: enWidgets,
  dating: enDating,
};

type Widen<T> = T extends string
  ? string
  : T extends Plural
    ? Plural
    : { [K in keyof T]: Widen<T[K]> };

/** The shape every language must fill in. */
export type Messages = Widen<typeof en>;

export const vi: Messages = {
  common: viCommon,
  errors: viErrors,
  auth: viAuth,
  diary: viDiary,
  memories: viMemories,
  rituals: viRituals,
  settings: viSettings,
  widgets: viWidgets,
  dating: viDating,
};
