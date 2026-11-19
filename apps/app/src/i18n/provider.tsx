import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';

import { useAuth } from '@/auth/auth-context';
import { localStore } from '@/lib/local-store';

import {
  deviceLocale,
  getLocale,
  isLocale,
  setCurrentLocale,
  subscribeLocale,
  translate,
  type Locale,
  type MessageKey,
  type Params,
} from './core';
import './runtime';

const PREF_KEY = 'pref.locale';

/**
 * A language picked while signed out; saved to the account at the next sign-in. Behind functions:
 * the React Compiler assumes module variables don't change, so components must not read a mutable
 * one directly.
 */
const picked: { value: Locale | null } = { value: null };
const peekPicked = (): Locale | null => picked.value;
function takePicked(): Locale | null {
  const v = picked.value;
  picked.value = null;
  return v;
}
function rememberPicked(l: Locale): void {
  picked.value = l;
}

/**
 * Picks the language: the account's saved language when signed in (unless the person just picked
 * one on the sign-in screen — then that becomes the account's), otherwise the one chosen on this
 * device, otherwise the device language.
 */
export function I18nSync({ children }: { children: ReactNode }) {
  const { user, updateProfile } = useAuth();
  const [chosen, setChosen] = useState<Locale | null>(null);

  useEffect(() => {
    localStore
      .get(PREF_KEY)
      .then((v) => isLocale(v) && setChosen(v))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (user && peekPicked()) {
      const l = takePicked()!;
      setCurrentLocale(l);
      if (user.locale !== l) void updateProfile({ locale: l }).catch(() => undefined);
      return;
    }
    const fromUser = user && isLocale(user.locale) ? user.locale : null;
    setCurrentLocale(fromUser ?? peekPicked() ?? chosen ?? deviceLocale());
  }, [user, chosen, updateProfile]);

  // Web: <html lang> follows the language, so screen readers pronounce Vietnamese correctly.
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const apply = () => {
      document.documentElement.lang = getLocale();
    };
    apply();
    return subscribeLocale(apply);
  }, []);

  return children;
}

export function useI18n() {
  const locale = useSyncExternalStore(subscribeLocale, getLocale, getLocale);
  const { user, updateProfile } = useAuth();

  const t = useCallback(
    (key: MessageKey, params?: Params) => translate(key, params, locale),
    [locale],
  );

  /** Change language: saved to the account when signed in, and on this device either way. */
  const setLocale = useCallback(
    async (l: Locale) => {
      setCurrentLocale(l);
      if (!user) rememberPicked(l);
      await localStore.set(PREF_KEY, l).catch(() => undefined);
      if (user && user.locale !== l) await updateProfile({ locale: l });
    },
    [user, updateProfile],
  );

  return useMemo(() => ({ t, locale, setLocale }), [t, locale, setLocale]);
}
