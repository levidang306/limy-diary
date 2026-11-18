import { describe, expect, it } from 'vitest';

import { makeScore } from './score.js';
import { excerpt, makeStoryboard, spread, TARGET_SECONDS, TIMING } from './storyboard.js';
import type { FilmEntry, FilmOptions, Scene } from './types.js';

const options: FilmOptions = {
  title: 'Our little film',
  length: 'medium',
  style: 'film',
  shape: 'vertical',
  music: true,
  seed: 42,
};

function entries(n: number, photoEvery = 2, from = new Date(Date.UTC(2026, 0, 1))): FilmEntry[] {
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(from.getTime() + i * 86_400_000 * 3);
    return {
      id: `e${String(i).padStart(4, '0')}`,
      occurredOn: d.toISOString().slice(0, 10),
      title: `Day ${i}`,
      body: `We walked by the lake and talked about everything. Day ${i}.`,
      author: i % 3 ? 'Linh' : 'Minh',
      photos: i % photoEvery === 0 ? [`p${i}a`, `p${i}b`, `p${i}c`] : [],
    };
  });
}

const kinds = (scenes: Scene[]) => scenes.map((s) => s.kind);

describe('storyboard', () => {
  it('opens, closes and fits the chosen length', () => {
    for (const length of ['short', 'medium', 'long'] as const) {
      const b = makeStoryboard(entries(200), { ...options, length });
      expect(b.scenes[0]!.kind).toBe('opening');
      expect(b.scenes.at(-1)!.kind).toBe('closing');
      expect(b.duration).toBeLessThanOrEqual(TARGET_SECONDS[length] + TIMING.photo);
      expect(b.duration).toBeGreaterThan(TARGET_SECONDS[length] * 0.8);
    }
  });

  it('cross-fades: each scene starts `fade` seconds before the previous one ends', () => {
    const b = makeStoryboard(entries(40), options);
    for (let i = 1; i < b.scenes.length; i++) {
      const prev = b.scenes[i - 1]!;
      expect(b.scenes[i]!.start).toBeCloseTo(prev.start + prev.duration - b.fade, 6);
    }
  });

  it('keeps time order and spreads memories across the whole period', () => {
    const list = entries(300);
    const b = makeStoryboard(list, options);
    const dates = b.scenes.flatMap((s) => ('date' in s ? [s.date] : []));
    expect([...dates].sort()).toEqual(dates);
    expect(dates[0]).toBe(list[0]!.occurredOn);
    expect(dates.at(-1)!.slice(0, 7)).toBe(list.at(-1)!.occurredOn.slice(0, 7));
  });

  it('mixes photos with quotes, at most two photos per memory', () => {
    const b = makeStoryboard(entries(60), { ...options, length: 'long' });
    const photos = b.scenes.filter((s) => s.kind === 'photo');
    const words = b.scenes.filter((s) => s.kind === 'words');
    expect(photos.length).toBeGreaterThan(words.length);
    expect(words.length).toBeGreaterThan(0);
    const perEntry = new Map<string, number>();
    for (const p of photos)
      if (p.kind === 'photo') perEntry.set(p.entryId, (perEntry.get(p.entryId) ?? 0) + 1);
    expect(Math.max(...perEntry.values())).toBeLessThanOrEqual(2);
  });

  it('adds month chapters for a few months, year chapters for long spans', () => {
    const months = makeStoryboard(entries(30, 2), options); // ~3 months
    expect(
      months.scenes
        .filter((s) => s.kind === 'chapter')
        .map((s) => (s.kind === 'chapter' ? s.period : '')),
    ).toEqual(['2026-01', '2026-02', '2026-03']);
    const years = makeStoryboard(entries(400, 2, new Date(Date.UTC(2024, 0, 1))), options);
    const periods = years.scenes.flatMap((s) => (s.kind === 'chapter' ? [s.period] : []));
    expect(periods.every((p) => p.length === 4)).toBe(true);
    expect(periods.length).toBeGreaterThanOrEqual(3);
  });

  it('works with words only, a single memory, and nothing at all', () => {
    const wordsOnly = makeStoryboard(
      entries(20, 1000).map((e) => ({ ...e, photos: [] })),
      options,
    );
    expect(kinds(wordsOnly.scenes)).toContain('words');
    expect(kinds(wordsOnly.scenes)).not.toContain('photo');
    expect(kinds(makeStoryboard(entries(1), options).scenes)).toEqual([
      'opening',
      'photo',
      'photo',
      'closing',
    ]);
    expect(kinds(makeStoryboard([], options).scenes)).toEqual(['opening', 'closing']);
  });

  it('is deterministic for a seed and keeps camera moves inside the photo', () => {
    const a = makeStoryboard(entries(80), options);
    const b = makeStoryboard(entries(80), options);
    expect(a).toEqual(b);
    for (const s of a.scenes) {
      if (s.kind !== 'photo') continue;
      for (const cam of [s.from, s.to]) {
        expect(cam.zoom).toBeGreaterThanOrEqual(1);
        expect(cam.x).toBeGreaterThanOrEqual(0);
        expect(cam.x).toBeLessThanOrEqual(1);
        expect(cam.y).toBeGreaterThanOrEqual(0);
        expect(cam.y).toBeLessThanOrEqual(1);
      }
      expect(Math.abs(s.tilt)).toBeLessThanOrEqual(3);
    }
  });
});

describe('text helpers', () => {
  it('excerpt keeps whole sentences or cuts at a word', () => {
    expect(excerpt('Short one.')).toBe('Short one.');
    const long =
      'Hôm nay trời mưa nhẹ. Chúng mình uống cà phê trứng. ' +
      'Rồi đi dạo rất lâu bên hồ '.repeat(10);
    const e = excerpt(long, 80);
    expect(e.length).toBeLessThanOrEqual(81);
    expect(e.startsWith('Hôm nay trời mưa nhẹ.')).toBe(true);
    expect(excerpt('x'.repeat(10) + ' ' + 'y'.repeat(200), 50).endsWith('…')).toBe(true);
  });

  it('spread keeps first and last and is even', () => {
    const list = Array.from({ length: 100 }, (_, i) => i);
    expect(spread(list, 5)).toEqual([0, 25, 50, 74, 99]);
    expect(spread(list, 200)).toHaveLength(100);
    expect(spread(list, 0)).toEqual([]);
  });
});

describe('music score', () => {
  it('fills the film, ends on a held chord, and is deterministic', () => {
    const notes = makeScore(60, 3);
    expect(notes.every((n) => n.time >= 0 && n.time < 60)).toBe(true);
    expect(new Set(notes.map((n) => n.voice))).toEqual(new Set(['pad', 'keys', 'bell', 'bass']));
    const last = Math.max(...notes.map((n) => n.time));
    expect(last).toBeGreaterThan(50);
    expect(notes.filter((n) => n.time === last).length).toBeGreaterThanOrEqual(4); // final chord
    expect(makeScore(60, 3)).toEqual(notes);
    expect(makeScore(60, 4)).not.toEqual(notes);
    expect(notes.every((n) => n.velocity > 0 && n.velocity <= 1)).toBe(true);
  });
});

describe('short films', () => {
  it('drop chapters that would crowd out the memories, and count every memory at the end', () => {
    const list = entries(50, 2, new Date(Date.UTC(2026, 6, 1))); // ~5 months
    const b = makeStoryboard(list, { ...options, length: 'short' });
    const chapters = b.scenes.filter((s) => s.kind === 'chapter').length;
    const memories = b.scenes.filter((s) => s.kind === 'photo' || s.kind === 'words').length;
    expect(chapters).toBe(0);
    expect(memories).toBeGreaterThanOrEqual(5);
    const closing = b.scenes.at(-1)!;
    expect(closing.kind === 'closing' && closing.memoryCount).toBe(50);
  });
});
