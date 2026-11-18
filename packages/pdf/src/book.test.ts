import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

import { PDFDocument, PDFName, PDFRawStream, StandardFonts } from 'pdf-lib';
import { describe, expect, it } from 'vitest';

import { buildMemoryBook } from './book.js';
import { sanitize, wrapText } from './text.js';
import { BookCancelledError, type BookDeps, type BookEntry, type BookInput } from './types.js';

const require = createRequire(import.meta.url);
const font = (pkg: string, file: string) =>
  new Uint8Array(readFileSync(join(dirname(require.resolve(`${pkg}/package.json`)), file)));
const fonts = {
  serif: font('@expo-google-fonts/fraunces', '600SemiBold/Fraunces_600SemiBold.ttf'),
  sans: font('@expo-google-fonts/be-vietnam-pro', '400Regular/BeVietnamPro_400Regular.ttf'),
  sansBold: font('@expo-google-fonts/be-vietnam-pro', '600SemiBold/BeVietnamPro_600SemiBold.ttf'),
};
const fixture = (f: string) =>
  new Uint8Array(readFileSync(new URL(`../fixtures/${f}`, import.meta.url)));
const JPEG = fixture('photo.jpg');
const PNG = fixture('photo.png');

const loadPhoto: BookDeps['loadPhoto'] = async (ref) =>
  ref.startsWith('bad')
    ? null
    : ref.startsWith('png')
      ? { bytes: PNG, type: 'png' }
      : { bytes: JPEG, type: 'jpeg' };

const entry = (i: number, over: Partial<BookEntry> = {}): BookEntry => ({
  id: `e${String(i).padStart(4, '0')}`,
  occurredOn: '2026-03-04',
  title: `Day ${i}`,
  body: 'We walked by the lake.',
  photos: [],
  ...over,
});

const base: BookInput = {
  template: 'polaroid',
  title: 'Our little book',
  subtitle: 'March 2026',
  coupleLine: 'Linh & Minh · 523 days together',
  entries: [],
  includePhotos: true,
  generatedOn: new Date('2026-11-18T10:00:00Z'),
};

/** Image XObjects in the saved file. */
async function imageCount(bytes: Uint8Array) {
  const doc = await PDFDocument.load(bytes);
  return doc.context
    .enumerateIndirectObjects()
    .filter(
      ([, o]) =>
        o instanceof PDFRawStream && o.dict.get(PDFName.of('Subtype')) === PDFName.of('Image'),
    ).length;
}

describe('text', () => {
  it('wraps to width, keeps paragraphs and breaks over-long words', async () => {
    const doc = await PDFDocument.create();
    const f = await doc.embedFont(StandardFonts.Helvetica);
    const lines = wrapText('one two three four five six\n\nseven ' + 'x'.repeat(80), f, 10, 60);
    expect(lines.every((l) => f.widthOfTextAtSize(l, 10) <= 60)).toBe(true);
    expect(lines).toContain('');
    expect(lines.join(' ').replace(/ +/g, ' ')).toContain('one two');
    expect(lines.filter((l) => /^x+$/.test(l)).length).toBeGreaterThan(1);
  });

  it('drops characters the font cannot draw, keeps Vietnamese (NFC)', () => {
    const charset = new Set([...'Đà Lạt ơi'.normalize('NFC')].map((c) => c.codePointAt(0)!));
    const decomposed = 'Đà Lạt ơi 💞'.normalize('NFD');
    expect(sanitize(decomposed, charset)).toBe('Đà Lạt ơi ');
  });
});

describe('memory book', () => {
  it.each(['polaroid', 'classic'] as const)(
    '%s: cover, months, entries, closing and page numbers',
    async (template) => {
      const res = await buildMemoryBook(
        {
          ...base,
          template,
          dedication: 'Cho em — cảm ơn vì tất cả 💞',
          entries: [
            entry(1, {
              occurredOn: '2026-04-02',
              title: 'Chuyến đi Đà Lạt',
              mood: 'great',
              author: 'Minh',
              photos: ['a', 'b', 'png1'],
            }),
            entry(2, {
              occurredOn: '2026-03-10',
              body: 'Phở ở góc phố. Em ăn mất cuốn chả giò cuối cùng 🥲',
              photos: ['c'],
            }),
            entry(3, { occurredOn: '2026-03-01', title: undefined, body: 'Rain all day.' }),
          ],
        },
        { fonts, loadPhoto, trace: true },
      );
      const doc = await PDFDocument.load(res.bytes);
      expect(doc.getTitle()).toBe('Our little book');
      expect(doc.getCreator()).toBe('Limy');
      expect(doc.getAuthor()).toBeUndefined(); // no names in metadata
      expect(res).toMatchObject({ entryCount: 3, photoCount: 4, skippedPhotos: 0 });
      expect(res.pageCount).toBe(doc.getPageCount());

      const texts = res.trace!.map((t) => t.text);
      // Cover → dedication → March → April → closing, in order.
      const at = (s: string) => texts.findIndex((t) => t.includes(s));
      expect(at('Our little book')).toBeLessThan(at('For you,'));
      expect(at('For you,')).toBeLessThan(texts.indexOf('March'));
      expect(texts.indexOf('March')).toBeLessThan(texts.indexOf('April'));
      expect(texts.indexOf('April')).toBeLessThan(at('To be continued'));
      // Entries oldest first, with date, mood and author labels.
      expect(at('Rain all day.')).toBeLessThan(at('Phở ở góc phố'));
      expect(texts).toContain('THURSDAY, APRIL 2, 2026 · FEELING GREAT · BY MINH');
      expect(texts.some((t) => t.includes('Chuyến đi Đà Lạt'))).toBe(true);
      // Emoji can't be drawn by the fonts and are left out rather than printed as boxes.
      expect(texts.some((t) => /\p{Extended_Pictographic}/u.test(t))).toBe(false);
      expect(texts).toContain('3 memories · 4 photos');
      // Cover and dedication are unnumbered; the closing page is.
      const numbers = res.trace!.filter((t) => t.text.startsWith('#')).map((t) => t.page);
      expect(numbers).not.toContain(1);
      expect(numbers).not.toContain(2);
      expect(numbers).toContain(res.pageCount);
      // Cover photo reuses the embedded image: 4 distinct photos → 4 image objects.
      expect(await imageCount(res.bytes)).toBe(4);
    },
  );

  it('flows a long entry across pages', async () => {
    const long = Array.from({ length: 900 }, (_, i) => `word${i}`).join(' ');
    const res = await buildMemoryBook(
      { ...base, entries: [entry(1, { body: `${long}\n\n${long}` })] },
      { fonts, trace: true },
    );
    const bodyPages = new Set(res.trace!.filter((t) => t.text.includes('word')).map((t) => t.page));
    expect(bodyPages.size).toBeGreaterThanOrEqual(4);
    expect(res.pageCount).toBeGreaterThanOrEqual(6); // cover + ≥4 body pages + closing
  });

  it('can leave photos out, and skips photos that fail to load', async () => {
    const entries = [entry(1, { photos: ['a', 'bad1'] }), entry(2, { photos: ['b'] })];
    const without = await buildMemoryBook(
      { ...base, entries, includePhotos: false },
      { fonts, loadPhoto },
    );
    expect(without.photoCount).toBe(0);
    expect(await imageCount(without.bytes)).toBe(0);
    const withBad = await buildMemoryBook({ ...base, entries }, { fonts, loadPhoto });
    expect(withBad).toMatchObject({ photoCount: 2, skippedPhotos: 1 });
  });

  it('handles an empty book and copies sub-array photo bytes safely', async () => {
    const empty = await buildMemoryBook({ ...base, entries: [] }, { fonts });
    expect(empty.pageCount).toBe(2); // cover + closing
    const padded = new Uint8Array(JPEG.length + 16);
    padded.set(JPEG, 16);
    const view = padded.subarray(16); // byteOffset ≠ 0, like a decrypted libsodium output
    const res = await buildMemoryBook(
      { ...base, entries: [entry(1, { photos: ['x'] })] },
      { fonts, loadPhoto: async () => ({ bytes: view, type: 'jpeg' }) },
    );
    expect(res.photoCount).toBe(1);
  });

  it('reports progress and can be cancelled', async () => {
    const seen: string[] = [];
    const signal = { aborted: false };
    const entries = Array.from({ length: 10 }, (_, i) => entry(i));
    await expect(
      buildMemoryBook(
        { ...base, entries },
        {
          fonts,
          signal,
          onProgress: (p) => {
            seen.push(`${p.phase}:${p.entriesDone}`);
            if (p.entriesDone === 3) signal.aborted = true;
          },
        },
      ),
    ).rejects.toBeInstanceOf(BookCancelledError);
    expect(seen.slice(0, 4)).toEqual(['layout:0', 'layout:1', 'layout:2', 'layout:3']);
  });

  it('builds a 200-entry, 150-photo book quickly', async () => {
    let photo = 0;
    const entries = Array.from({ length: 200 }, (_, i) =>
      entry(i, {
        occurredOn: `2026-${String(1 + (i % 12)).padStart(2, '0')}-${String(1 + (i % 28)).padStart(2, '0')}`,
        body: 'Một ngày thật đẹp. '.repeat(20 + (i % 30)),
        photos: Array.from({ length: i % 4 === 3 ? 0 : 1 }, () => `p${photo++}`),
      }),
    ).map((e, i) => (i < 50 ? e : e));
    // Top up to exactly 150 photos.
    for (let i = 0; photo < 150; i++) entries[i]!.photos.push(`p${photo++}`);
    const started = performance.now();
    const res = await buildMemoryBook({ ...base, entries }, { fonts, loadPhoto });
    const ms = performance.now() - started;
    expect(res).toMatchObject({ entryCount: 200, photoCount: 150 });
    expect(ms).toBeLessThan(20_000);
    console.info(
      `200 entries / 150 photos → ${res.pageCount} pages, ${(res.bytes.length / 1e6).toFixed(1)} MB in ${Math.round(ms)} ms`,
    );
  });
});
