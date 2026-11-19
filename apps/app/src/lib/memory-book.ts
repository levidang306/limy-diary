import { Fraunces_600SemiBold } from '@expo-google-fonts/fraunces';
import {
  BeVietnamPro_400Regular,
  BeVietnamPro_600SemiBold,
} from '@expo-google-fonts/be-vietnam-pro';
import {
  buildMemoryBook,
  type BookEntry,
  type BookFonts,
  type BookLabels,
  type BookProgress,
  type LoadedPhoto,
  type TemplateId,
} from '@limy/pdf';
import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';
import { Platform } from 'react-native';

import type { DiaryEntry, ListScope } from '@/diary/diary-store';
import type { Locale } from '@/i18n/core';
import { translate } from '@/i18n/runtime';
import { getCrypto } from '@/lib/crypto';
import { fromDay, today } from '@/lib/dates';
import { loadPhotoBytes } from '@/lib/photos';

export type BookKind = ListScope; // PERSONAL = My Diary · SHARED = Our Memories · ALL = Our Complete Journey
export type BookPeriod =
  | { type: 'all' }
  | { type: 'year'; year: string }
  | { type: 'month'; month: string } // YYYY-MM
  | { type: 'range'; from: string; to: string };

export interface BookRequest {
  kind: BookKind;
  period: BookPeriod;
  template: TemplateId;
  title: string;
  dedication?: string;
  includePhotos: boolean;
  /** Add "N days together" to the cover (needs the couple's start date). */
  showDuration: boolean;
}

export interface BookContext {
  /** From the diary store (decrypts on this device). */
  listAll: (scope: ListScope, from?: string, to?: string) => Promise<DiaryEntry[]>;
  fetchEntry: (id: string) => Promise<DiaryEntry>;
  me: { id: string; name: string };
  partnerName: string | null;
  startDate?: string;
  /** App language: dates, the default title and every label printed in the keepsake. */
  locale: Locale;
}

export type BookStage =
  { stage: 'entries' } | { stage: 'layout'; progress: BookProgress } | { stage: 'saving' };

/** "Our Complete Journey" / "Our Memories" / "My Diary" in the given language. */
export function kindTitle(kind: BookKind, locale: Locale): string {
  return translate(`memories.kinds.${kind}.title` as const, undefined, locale);
}

/** "{n} days together" for covers and closing cards. */
export function daysTogetherLabel(n: number, locale: Locale): string {
  return translate('memories.keepsake.daysTogether', { count: n }, locale);
}

/** Everything the PDF prints besides your own words, in the app's language. */
export function bookLabels(locale: Locale): BookLabels {
  const t = (key: Parameters<typeof translate>[0], params?: Record<string, number>) =>
    translate(key, params, locale);
  return {
    forYou: t('memories.book.labels.forYou'),
    theEnd: t('memories.book.labels.theEnd'),
    closing: t('memories.book.labels.closing'),
    madeWith: t('memories.book.labels.madeWith'),
    by: t('memories.book.labels.by'),
    coverFooter: t('memories.book.labels.coverFooter'),
    feeling: {
      great: t('memories.book.labels.feeling.great'),
      good: t('memories.book.labels.feeling.good'),
      okay: t('memories.book.labels.feeling.okay'),
      low: t('memories.book.labels.feeling.low'),
      bad: t('memories.book.labels.feeling.bad'),
    },
    memories: (n) => t('common.count.memories', { count: n }),
    photos: (n) => t('common.count.photos', { count: n }),
  };
}

// ---- fonts (the app's own, embedded so Vietnamese prints correctly) ----------------------

let fontCache: Promise<BookFonts> | null = null;

async function assetBytes(mod: number | string): Promise<Uint8Array> {
  const asset = Asset.fromModule(mod);
  await asset.downloadAsync();
  const uri = asset.localUri ?? asset.uri;
  if (Platform.OS === 'web') return new Uint8Array(await (await fetch(uri)).arrayBuffer());
  return new File(uri).bytes();
}

export function loadBookFonts(): Promise<BookFonts> {
  fontCache ??= Promise.all([
    assetBytes(Fraunces_600SemiBold),
    assetBytes(BeVietnamPro_400Regular),
    assetBytes(BeVietnamPro_600SemiBold),
  ])
    .then(([serif, sans, sansBold]) => ({ serif, sans, sansBold }))
    .catch((e) => {
      fontCache = null;
      throw e;
    });
  return fontCache;
}

// ---- labels ---------------------------------------------------------------------------

export function periodRange(p: BookPeriod): { from?: string; to?: string } {
  switch (p.type) {
    case 'all':
      return {};
    case 'year':
      return { from: `${p.year}-01-01`, to: `${p.year}-12-31` };
    case 'month': {
      const [y, m] = p.month.split('-').map(Number);
      const last = new Date(y!, m!, 0).getDate();
      return { from: `${p.month}-01`, to: `${p.month}-${String(last).padStart(2, '0')}` };
    }
    case 'range':
      return { from: p.from, to: p.to };
  }
}

export function periodLabel(p: BookPeriod, locale: string, entries: { occurredOn: string }[] = []) {
  const fmt = (day: string, o: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale, o).format(fromDay(day));
  switch (p.type) {
    case 'all': {
      const years = entries.map((e) => e.occurredOn.slice(0, 4)).sort();
      if (!years.length) return '';
      return years[0] === years.at(-1) ? years[0]! : `${years[0]} – ${years.at(-1)}`;
    }
    case 'year':
      return p.year;
    case 'month':
      return fmt(`${p.month}-01`, { month: 'long', year: 'numeric' });
    case 'range': {
      const o: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' };
      return `${fmt(p.from, o)} – ${fmt(p.to, o)}`;
    }
  }
}

function slug(s: string) {
  return (
    s
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/đ/gi, 'd')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 40) || 'book'
  );
}

export function bookFilename(req: BookRequest): string {
  const p = req.period;
  const when =
    p.type === 'all'
      ? today()
      : p.type === 'year'
        ? p.year
        : p.type === 'month'
          ? p.month
          : `${p.from}_${p.to}`;
  return `limy-${slug(req.title)}-${when}.pdf`;
}

function daysSince(startDate: string): number | null {
  const start = fromDay(startDate);
  const now = fromDay(today());
  const days = Math.round((now.getTime() - start.getTime()) / 86_400_000) + 1;
  return days > 0 ? days : null;
}

const imageType = (b: Uint8Array): LoadedPhoto['type'] | null =>
  b[0] === 0xff && b[1] === 0xd8
    ? 'jpeg'
    : b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47
      ? 'png'
      : null;

// ---- build ----------------------------------------------------------------------------

export interface MadeBook {
  bytes: Uint8Array;
  filename: string;
  pageCount: number;
  entryCount: number;
  photoCount: number;
  /** Entries this device couldn't decrypt (left out). */
  unreadable: number;
  skippedPhotos: number;
}

/**
 * Collect, decrypt and lay out a memory book — all on this device. Only entries this user can
 * decrypt can ever be included, so a partner's personal entries are impossible to export.
 */
/** Decrypted memories in scope, ready for a keepsake (book or film), plus a photo loader. */
export interface Memories {
  entries: BookEntry[];
  /** Entries this device couldn't decrypt (left out). */
  unreadable: number;
  /** "Linh & Minh" (or just your name for a personal keepsake). */
  names: string;
  daysTogether: number | null;
  /** Downloads + decrypts one photo (refs are `entryId|mediaId`), refreshing expired URLs. */
  loadPhoto: (ref: string) => Promise<LoadedPhoto | null>;
}

/**
 * Collect and decrypt everything in scope — all on this device. Only entries this user can
 * decrypt can ever be included, so a partner's personal entries are impossible to export.
 */
export async function collectMemories(
  kind: BookKind,
  period: BookPeriod,
  ctx: BookContext,
  showDuration: boolean,
): Promise<Memories> {
  const { from, to } = periodRange(period);
  const all = await ctx.listAll(kind, from, to);
  const readable = all.filter(
    (e) => e.payload && e.dek && !e.deletedAt && e.status === 'PUBLISHED',
  );
  const byId = new Map(readable.map((e) => [e.id, e]));
  const authorName = (id: string) =>
    id === ctx.me.id
      ? ctx.me.name
      : (ctx.partnerName ?? translate('common.people.yourPartner', undefined, ctx.locale));

  const entries: BookEntry[] = readable.map((e) => {
    const p = e.payload!;
    // Photos in the payload's display order, only those actually attached.
    const attached = new Set(e.media.map((m) => m.id));
    const order = p.media?.map((m) => m.id) ?? e.media.map((m) => m.id);
    return {
      id: e.id,
      occurredOn: e.occurredOn,
      ...(p.title ? { title: p.title } : {}),
      body: p.body,
      ...(p.mood ? { mood: p.mood } : {}),
      ...(kind !== 'PERSONAL' ? { author: authorName(e.authorId) } : {}),
      photos: order.filter((id) => attached.has(id)).map((id) => `${e.id}|${id}`),
    };
  });

  const crypto = await getCrypto();
  async function loadPhoto(ref: string): Promise<LoadedPhoto | null> {
    const [entryId, mediaId] = ref.split('|') as [string, string];
    let entry = byId.get(entryId);
    let media = entry?.media.find((m) => m.id === mediaId);
    // Signed URLs live 15 minutes; long exports refresh them as they go.
    if (entry && media && new Date(media.expiresAt).getTime() < Date.now() + 30_000) {
      entry = await ctx.fetchEntry(entryId);
      byId.set(entryId, entry);
      media = entry.media.find((m) => m.id === mediaId);
    }
    if (!entry?.dek || !media) return null;
    const bytes = await loadPhotoBytes(crypto, entry.dek, media.id, media.url, 'photo');
    const type = imageType(bytes);
    return type ? { bytes, type } : null;
  }

  const names =
    kind === 'PERSONAL'
      ? ctx.me.name
      : ctx.partnerName
        ? `${ctx.me.name} & ${ctx.partnerName}`
        : ctx.me.name;
  const daysTogether =
    showDuration && kind !== 'PERSONAL' && ctx.startDate ? daysSince(ctx.startDate) : null;
  return { entries, unreadable: all.length - readable.length, names, daysTogether, loadPhoto };
}

export async function makeMemoryBook(
  req: BookRequest,
  ctx: BookContext,
  onStage: (s: BookStage) => void,
  signal: { readonly aborted: boolean },
): Promise<MadeBook | null> {
  onStage({ stage: 'entries' });
  const [fonts, memories] = await Promise.all([
    loadBookFonts(),
    collectMemories(req.kind, req.period, ctx, req.showDuration),
  ]);
  if (signal.aborted) return null;
  const { entries, loadPhoto, names } = memories;
  const days = memories.daysTogether;

  const result = await buildMemoryBook(
    {
      template: req.template,
      title: req.title.trim() || kindTitle(req.kind, ctx.locale),
      subtitle: periodLabel(req.period, ctx.locale, entries),
      coupleLine: days ? `${names} · ${daysTogetherLabel(days, ctx.locale)}` : names,
      ...(req.dedication?.trim() ? { dedication: req.dedication.trim() } : {}),
      entries,
      includePhotos: req.includePhotos,
      locale: ctx.locale,
      labels: bookLabels(ctx.locale),
    },
    {
      fonts,
      loadPhoto,
      signal,
      onProgress: (progress) =>
        onStage(progress.phase === 'saving' ? { stage: 'saving' } : { stage: 'layout', progress }),
    },
  );
  return {
    bytes: result.bytes,
    filename: bookFilename(req),
    pageCount: result.pageCount,
    entryCount: result.entryCount,
    photoCount: result.photoCount,
    unreadable: memories.unreadable,
    skippedPhotos: result.skippedPhotos,
  };
}
