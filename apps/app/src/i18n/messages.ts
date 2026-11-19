import type { Plural } from './core';
import enAuth from './en/auth';
import enCommon from './en/common';
import enDiary from './en/diary';
import enErrors from './en/errors';
import enMemories from './en/memories';
import enSettings from './en/settings';
import viAuth from './vi/auth';
import viCommon from './vi/common';
import viDiary from './vi/diary';
import viErrors from './vi/errors';
import viMemories from './vi/memories';
import viSettings from './vi/settings';

/**
 * Namespaces: common (shared words, nav), errors (API error codes), auth (sign-in, onboarding,
 * unlock, join), diary (write/read/calendar/social), memories (timeline, book, film), settings
 * (profile, couple, devices, report, delete, home).
 */
export const en = {
  common: enCommon,
  errors: enErrors,
  auth: enAuth,
  diary: enDiary,
  memories: enMemories,
  settings: enSettings,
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
  settings: viSettings,
};
