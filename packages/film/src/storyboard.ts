import { hash, rng } from './random.js';
import type { Camera, FilmEntry, FilmLength, FilmOptions, Scene, Storyboard } from './types.js';

export const TARGET_SECONDS: Record<FilmLength, number> = { short: 30, medium: 60, long: 120 };
export const TIMING = {
  fade: 0.9,
  opening: 5,
  closing: 6,
  chapter: 2.6,
  photo: 3.9,
  words: 4.6,
} as const;

/** Omit that distributes over a union (plain Omit collapses it). */
type DistOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

type Item =
  { kind: 'photo'; entry: FilmEntry; photo: string } | { kind: 'words'; entry: FilmEntry };

/** First sentences up to ~`max` characters, cut at a word boundary. */
export function excerpt(text: string, max = 150): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const sentences = clean.match(/[^.!?…]+[.!?…]+(\s|$)/g) ?? [];
  let out = '';
  for (const s of sentences) {
    if ((out + s).trim().length > max) break;
    out += s;
  }
  if (out.trim().length >= max * 0.5) return out.trim();
  const cut = clean.slice(0, max);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), max * 0.6)).trim()}…`;
}

/** `k` items spread evenly over a chronological list (always keeps first and last). */
export function spread<T>(list: T[], k: number): T[] {
  if (k >= list.length) return list;
  if (k <= 0) return [];
  if (k === 1) return [list[Math.floor(list.length / 2)]!];
  const out: T[] = [];
  for (let i = 0; i < k; i++) out.push(list[Math.round((i * (list.length - 1)) / (k - 1))]!);
  return out;
}

function camera(r: () => number): { from: Camera; to: Camera } {
  const zoomIn = r() < 0.6;
  const a = 1.02 + r() * 0.05;
  const b = a + 0.1 + r() * 0.05;
  const p = () => 0.25 + r() * 0.5;
  return {
    from: { zoom: zoomIn ? a : b, x: p(), y: p() },
    to: { zoom: zoomIn ? b : a, x: p(), y: p() },
  };
}

/**
 * Turn memories into a sequence of scenes: opening, (chapters,) photos and words spread
 * evenly across the period, closing. Scenes overlap by `fade` seconds for cross-fades.
 */
export function makeStoryboard(entries: FilmEntry[], options: FilmOptions): Storyboard {
  const r = rng(options.seed ?? hash(entries.map((e) => e.id).join()));
  const sorted = [...entries].sort((a, b) =>
    a.occurredOn === b.occurredOn ? a.id.localeCompare(b.id) : a.occurredOn < b.occurredOn ? -1 : 1,
  );

  // Candidates: up to two photos per memory; words for memories without photos.
  const photos: Item[] = [];
  const words: Item[] = [];
  for (const e of sorted) {
    e.photos.slice(0, 2).forEach((photo) => photos.push({ kind: 'photo', entry: e, photo }));
    if (e.photos.length === 0 && (e.body.trim().length >= 12 || e.title?.trim())) {
      words.push({ kind: 'words', entry: e });
    }
  }

  const step = (d: number) => d - TIMING.fade;
  const target = TARGET_SECONDS[options.length];
  let budget = target - step(TIMING.opening) - TIMING.closing;

  // Chapters: by month for short spans, by year for long ones — but only if they cost at most a
  // fifth of the film (dates stay on every caption either way).
  const months = new Set([...photos, ...words].map((i) => i.entry.occurredOn.slice(0, 7)));
  const years = new Set([...months].map((m) => m.slice(0, 4)));
  const affordable = (n: number) => n * step(TIMING.chapter) <= budget * 0.2;
  const chapterBy: 'month' | 'year' | null =
    months.size >= 2 && months.size <= 6 && affordable(months.size)
      ? 'month'
      : years.size >= 2 && affordable(years.size)
        ? 'year'
        : null;
  const chapterCount = chapterBy === 'month' ? months.size : chapterBy === 'year' ? years.size : 0;
  budget -= chapterCount * step(TIMING.chapter);

  // Roughly one quote for every three photos, when there are both.
  const avgPhoto = step(TIMING.photo);
  const avgWords = step(TIMING.words);
  let nWords = photos.length
    ? Math.min(words.length, Math.floor(budget / (3 * avgPhoto + avgWords)))
    : 0;
  let nPhotos = Math.min(photos.length, Math.floor((budget - nWords * avgWords) / avgPhoto));
  if (!photos.length) nWords = Math.min(words.length, Math.max(1, Math.floor(budget / avgWords)));
  nPhotos = Math.max(0, nPhotos);

  const chosen = [...spread(photos, nPhotos), ...spread(words, nWords)].sort((a, b) =>
    a.entry.occurredOn === b.entry.occurredOn
      ? a.entry.id.localeCompare(b.entry.id)
      : a.entry.occurredOn < b.entry.occurredOn
        ? -1
        : 1,
  );

  const scenes: Scene[] = [];
  let t = 0;
  const push = (s: DistOmit<Scene, 'start'>) => {
    scenes.push({ ...s, start: t } as Scene);
    t += s.duration - TIMING.fade;
  };
  push({ kind: 'opening', duration: TIMING.opening });
  let chapter = '';
  for (const item of chosen) {
    const e = item.entry;
    const key =
      chapterBy === 'month'
        ? e.occurredOn.slice(0, 7)
        : chapterBy === 'year'
          ? e.occurredOn.slice(0, 4)
          : '';
    if (chapterBy && key !== chapter) {
      chapter = key;
      push({ kind: 'chapter', duration: TIMING.chapter, period: key });
    }
    if (item.kind === 'photo') {
      const cap = e.title?.trim() || (e.body.trim() ? excerpt(e.body, 70) : undefined);
      push({
        kind: 'photo',
        duration: TIMING.photo,
        entryId: e.id,
        photo: item.photo,
        date: e.occurredOn,
        ...(cap ? { caption: cap } : {}),
        ...(e.author ? { author: e.author } : {}),
        ...camera(r),
        tilt: (r() - 0.5) * 6,
      });
    } else {
      push({
        kind: 'words',
        duration: TIMING.words,
        entryId: e.id,
        date: e.occurredOn,
        ...(e.title?.trim() ? { title: e.title.trim() } : {}),
        text: excerpt(e.body || e.title || ''),
        ...(e.author ? { author: e.author } : {}),
      });
    }
  }
  push({
    kind: 'closing',
    duration: TIMING.closing,
    memoryCount: entries.length,
  });
  const last = scenes.at(-1)!;
  return { duration: last.start + last.duration, fade: TIMING.fade, scenes };
}
