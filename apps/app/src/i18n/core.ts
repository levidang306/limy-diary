/**
 * Tiny typed i18n (EN/VI). Messages are plain objects per namespace (`en/*.ts` is the source of
 * truth; `vi/*.ts` must have exactly the same keys — the compiler checks). A leaf is a string with
 * `{name}` placeholders, or `{ one, other }` for counts (chosen with Intl.PluralRules; Vietnamese
 * only uses `other`).
 *
 * `translate()` works outside React (stores, API errors); components use `useI18n()` so they
 * re-render when the language changes.
 */
import type { Messages } from './messages';

export const LOCALES = ['en', 'vi'] as const;
export type Locale = (typeof LOCALES)[number];

export type Plural = { one?: string; other: string };
type Leaf = string | Plural;

/** "auth.signIn.title" style keys for every leaf. */
export type MessageKey = Paths<Messages>;
type Paths<T, P extends string = ''> = {
  [K in keyof T & string]: T[K] extends Leaf ? `${P}${K}` : Paths<T[K], `${P}${K}.`>;
}[keyof T & string];

export type Params = Record<string, string | number>;

let dictionaries: Record<Locale, Messages> | null = null;
let current: Locale = 'en';
const listeners = new Set<() => void>();

export function registerMessages(d: Record<Locale, Messages>): void {
  dictionaries = d;
}

export function getLocale(): Locale {
  return current;
}

export function setCurrentLocale(l: Locale): void {
  if (l === current) return;
  current = l;
  listeners.forEach((fn) => fn());
}

export function subscribeLocale(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export const isLocale = (v: unknown): v is Locale => LOCALES.includes(v as Locale);

/** Best guess from the device / browser language: Vietnamese if it says so, otherwise English. */
export function deviceLocale(): Locale {
  try {
    const tag = Intl.DateTimeFormat().resolvedOptions().locale.toLowerCase();
    return tag.startsWith('vi') ? 'vi' : 'en';
  } catch {
    return 'en';
  }
}

function lookup(d: Messages, key: string): Leaf | undefined {
  let node: unknown = d;
  for (const part of key.split('.')) {
    if (node && typeof node === 'object' && part in node)
      node = (node as Record<string, unknown>)[part];
    else return undefined;
  }
  return typeof node === 'string' || (node && typeof node === 'object' && 'other' in node)
    ? (node as Leaf)
    : undefined;
}

const pluralRules = new Map<Locale, Intl.PluralRules>();

export function translate(key: MessageKey, params?: Params, locale: Locale = current): string {
  if (!dictionaries) throw new Error('i18n messages not registered');
  const leaf = lookup(dictionaries[locale], key) ?? lookup(dictionaries.en, key);
  if (leaf === undefined) return key;
  let text: string;
  if (typeof leaf === 'string') text = leaf;
  else {
    const n = Number(params?.count ?? 0);
    let rules = pluralRules.get(locale);
    if (!rules) pluralRules.set(locale, (rules = new Intl.PluralRules(locale)));
    text = (rules.select(n) === 'one' ? leaf.one : undefined) ?? leaf.other;
  }
  if (!params) return text;
  return text.replace(/\{(\w+)\}/g, (m, name: string) =>
    name in params
      ? name === 'count'
        ? formatNumber(Number(params[name]), locale)
        : String(params[name])
      : m,
  );
}

export function formatNumber(n: number, locale: Locale = current): string {
  return new Intl.NumberFormat(locale).format(n);
}
