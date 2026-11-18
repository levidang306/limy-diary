import type { FilmLength, FilmProgress, FilmShape, FilmStyle } from '@limy/film';

import type { BookContext, BookKind, BookPeriod } from './memory-book';

export interface FilmRequest {
  kind: BookKind;
  period: BookPeriod;
  title: string;
  style: FilmStyle;
  shape: FilmShape;
  length: FilmLength;
  music: boolean;
  showDuration: boolean;
}

export type FilmStage = { stage: 'memories' } | { stage: 'film'; progress: FilmProgress };

export interface MadeFilm {
  url: string;
  bytes: Uint8Array;
  filename: string;
  mimeType: string;
  duration: number;
  width: number;
  height: number;
  memoryCount: number;
  hasAudio: boolean;
  unreadable: number;
  skippedPhotos: number;
}

export type FilmContext = BookContext;
