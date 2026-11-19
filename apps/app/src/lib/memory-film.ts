import { translate } from '@/i18n/runtime';

import type { FilmContext, FilmRequest, FilmStage, MadeFilm } from './memory-film-types';

/**
 * Phones: films are made with WebCodecs, which React Native's JS engine doesn't have yet.
 * (Planned: run the same code in a WebView, or a native encoder.)
 */
export function canMakeFilmsHere(): boolean {
  return false;
}

export async function makeFilm(
  _req: FilmRequest,
  _ctx: FilmContext,
  _onStage: (s: FilmStage) => void,
  _signal: { readonly aborted: boolean },
): Promise<MadeFilm | null> {
  throw new Error(translate('memories.film.webOnlyError'));
}
