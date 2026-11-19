/**
 * Messages registered with the core, plus helpers usable outside React. Import from here (not from
 * `@/i18n`) in modules the provider depends on, e.g. the API client, to avoid import cycles.
 */
import {
  deviceLocale,
  getLocale,
  registerMessages,
  setCurrentLocale,
  translate,
  type MessageKey,
} from './core';
import { en, vi } from './messages';

registerMessages({ en, vi });
setCurrentLocale(deviceLocale());

export { getLocale, translate };

/** Localized message for an API error code, or `fallback` (the server's English text). */
export function translateError(code: string, fallback: string): string {
  if (code in en.errors) return translate(`errors.${code}` as MessageKey, undefined, getLocale());
  return fallback;
}
