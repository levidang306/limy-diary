import { canMakeFilms, makeMemoryFilm, type FilmEntry } from '@limy/film';

import { translate } from '@/i18n/runtime';

import {
  collectMemories,
  daysTogetherLabel,
  kindTitle,
  loadBookFonts,
  periodLabel,
} from './memory-book';
import type { FilmContext, FilmRequest, FilmStage, MadeFilm } from './memory-film-types';

export function canMakeFilmsHere(): boolean {
  return canMakeFilms();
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
      .slice(0, 40) || 'film'
  );
}

/**
 * Decrypt the memories in scope and make a film of them — storyboard, music, frames and the
 * encoding all run in this tab; nothing is uploaded.
 */
export async function makeFilm(
  req: FilmRequest,
  ctx: FilmContext,
  onStage: (s: FilmStage) => void,
  signal: { readonly aborted: boolean },
): Promise<MadeFilm | null> {
  onStage({ stage: 'memories' });
  const [fonts, memories] = await Promise.all([
    loadBookFonts(),
    collectMemories(req.kind, req.period, ctx, req.showDuration),
  ]);
  if (signal.aborted) return null;
  if (memories.entries.length === 0) {
    return {
      url: '',
      bytes: new Uint8Array(),
      filename: '',
      mimeType: '',
      duration: 0,
      width: 0,
      height: 0,
      memoryCount: 0,
      hasAudio: false,
      unreadable: memories.unreadable,
      skippedPhotos: 0,
    };
  }
  const entries: FilmEntry[] = memories.entries;
  const title = req.title.trim() || kindTitle(req.kind, ctx.locale);
  const { locale } = ctx;
  const film = await makeMemoryFilm(
    entries,
    {
      title,
      subtitle: periodLabel(req.period, ctx.locale, entries),
      names: memories.names,
      daysTogether: memories.daysTogether,
      length: req.length,
      style: req.style,
      shape: req.shape,
      music: req.music,
      locale,
      labels: {
        toBeContinued: translate('memories.film.labels.toBeContinued', undefined, locale),
        madeWith: translate('memories.film.labels.madeWith', undefined, locale),
        daysTogether: (n) => daysTogetherLabel(n, locale),
        memories: (n) => translate('common.count.memories', { count: n }, locale),
      },
    },
    {
      fonts,
      loadPhoto: async (ref) => (await memories.loadPhoto(ref))?.bytes ?? null,
      onProgress: (progress) => onStage({ stage: 'film', progress }),
      signal,
    },
  );
  const blob = new Blob([film.bytes as Uint8Array<ArrayBuffer>], { type: film.mimeType });
  return {
    url: URL.createObjectURL(blob),
    bytes: film.bytes,
    filename: `limy-${slug(title)}.${film.extension}`,
    mimeType: film.mimeType,
    duration: film.duration,
    width: film.width,
    height: film.height,
    memoryCount: entries.length,
    hasAudio: film.hasAudio,
    unreadable: memories.unreadable,
    skippedPhotos: film.skippedPhotos,
  };
}
