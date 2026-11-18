import { rgb, type RGB } from 'pdf-lib';

import type { TemplateId } from './types.js';

export interface Theme {
  id: TemplateId;
  page: RGB;
  text: RGB;
  muted: RGB;
  accent: RGB;
  soft: RGB;
  rule: RGB;
  /** Polaroid frames around photos (null = plain photos with a hairline border). */
  frame: { fill: RGB; shadow: RGB; pad: number; bottom: number } | null;
  monthHeading: 'centered' | 'left';
}

const hex = (h: string) =>
  rgb(
    parseInt(h.slice(1, 3), 16) / 255,
    parseInt(h.slice(3, 5), 16) / 255,
    parseInt(h.slice(5, 7), 16) / 255,
  );

/** "Polaroid": warm cream pages, photos in white frames, centred headings (Limy's own palette). */
const polaroid: Theme = {
  id: 'polaroid',
  page: hex('#FFF8F1'),
  text: hex('#3B2F2F'),
  muted: hex('#8A7B76'),
  accent: hex('#C8566E'),
  soft: hex('#F7C6CF'),
  rule: hex('#EADBD2'),
  frame: { fill: hex('#FFFFFF'), shadow: hex('#E8DCD3'), pad: 7, bottom: 20 },
  monthHeading: 'centered',
};

/** "Classic": white pages, deep-rose accents, left-aligned headings, plain photos. */
const classic: Theme = {
  id: 'classic',
  page: hex('#FFFFFF'),
  text: hex('#222222'),
  muted: hex('#76706D'),
  accent: hex('#8E3B4D'),
  soft: hex('#F3E6E8'),
  rule: hex('#DDD5D2'),
  frame: null,
  monthHeading: 'left',
};

export const THEMES: Record<TemplateId, Theme> = { polaroid, classic };

/** A5 portrait, in PDF points. */
export const PAGE = { width: 419.53, height: 595.28 } as const;
export const MARGIN = { x: 44, top: 54, bottom: 58 } as const;
