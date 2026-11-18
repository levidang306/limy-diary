import fontkit from '@pdf-lib/fontkit';
import {
  PDFDocument,
  clip,
  endPath,
  popGraphicsState,
  pushGraphicsState,
  rectangle,
  type PDFFont,
  type PDFImage,
  type PDFPage,
  type RGB,
} from 'pdf-lib';

import { MARGIN, PAGE, THEMES, type Theme } from './templates.js';
import { sanitize, wrapText } from './text.js';
import {
  BookCancelledError,
  type BookDeps,
  type BookEntry,
  type BookInput,
  type BookLabels,
  type BookResult,
} from './types.js';

export const DEFAULT_LABELS: BookLabels = {
  forYou: 'For you,',
  theEnd: 'To be continued…',
  closing:
    'Made on your own device from your end-to-end encrypted diary. Nobody else — not even Limy — could read these pages.',
  madeWith: 'Made with Limy',
  by: 'by',
  coverFooter: 'A LIMY MEMORY BOOK',
  feeling: {
    great: 'Feeling great',
    good: 'Feeling good',
    okay: 'Feeling okay',
    low: 'Feeling low',
    bad: 'Feeling rough',
  },
  memories: (n) => `${n} ${n === 1 ? 'memory' : 'memories'}`,
  photos: (n) => `${n} ${n === 1 ? 'photo' : 'photos'}`,
};

const HEART =
  'M 0 -5 C -2 -9 -10 -9 -10 -2.5 C -10 3 -4 6.5 0 10 C 4 6.5 10 3 10 -2.5 C 10 -9 2 -9 0 -5 Z';

const tick = () =>
  new Promise<void>((resolve) =>
    (globalThis as unknown as { setTimeout: (f: () => void, ms: number) => void }).setTimeout(
      resolve,
      0,
    ),
  );

/** pdf-lib reads `bytes.buffer` from offset 0, so views into larger buffers must be copied. */
const own = (b: Uint8Array) =>
  b.byteOffset === 0 && b.byteLength === b.buffer.byteLength ? b : b.slice();

const dateOf = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y!, m! - 1, d!));
};

type Align = 'left' | 'center';
interface Style {
  font: PDFFont;
  size: number;
  color: RGB;
  lineHeight: number;
  align?: Align;
}

/** Page writer: a cursor that flows text and photos down the page and starts new pages. */
class Writer {
  readonly pages: { page: PDFPage; numbered: boolean }[] = [];
  page!: PDFPage;
  y = 0;
  readonly cw = PAGE.width - 2 * MARGIN.x;
  readonly trace?: { page: number; text: string }[];
  private readonly charsets = new Map<PDFFont, Set<number>>();

  constructor(
    readonly doc: PDFDocument,
    readonly theme: Theme,
    trace: boolean,
  ) {
    if (trace) this.trace = [];
  }

  newPage(numbered = true) {
    const page = this.doc.addPage([PAGE.width, PAGE.height]);
    page.drawRectangle({
      x: 0,
      y: 0,
      width: PAGE.width,
      height: PAGE.height,
      color: this.theme.page,
    });
    this.pages.push({ page, numbered });
    this.page = page;
    this.y = PAGE.height - MARGIN.top;
  }

  room() {
    return this.y - MARGIN.bottom;
  }

  ensure(h: number) {
    if (this.room() < h) this.newPage();
  }

  clean(text: string, font: PDFFont) {
    let set = this.charsets.get(font);
    if (!set) {
      set = new Set(font.getCharacterSet());
      this.charsets.set(font, set);
    }
    return sanitize(text, set);
  }

  lines(text: string, s: Style, width = this.cw) {
    return wrapText(this.clean(text, s.font), s.font, s.size, width);
  }

  /** Draw one line at the cursor (top of the line box) and move down. */
  line(text: string, s: Style, x: number = MARGIN.x, width: number = this.cw) {
    if (text) {
      const w = s.font.widthOfTextAtSize(text, s.size);
      const dx = s.align === 'center' ? (width - w) / 2 : 0;
      this.page.drawText(text, {
        x: x + dx,
        y: this.y - s.size * 0.8 - (s.lineHeight - s.size) / 2,
        size: s.size,
        font: s.font,
        color: s.color,
      });
      this.trace?.push({ page: this.pages.length, text });
    }
    this.y -= s.lineHeight;
  }

  /** Wrapped paragraph that may continue on the next pages. */
  paragraph(text: string, s: Style, x: number = MARGIN.x, width: number = this.cw) {
    for (const l of this.lines(text, s, width)) {
      this.ensure(s.lineHeight);
      this.line(l, s, x, width);
    }
  }

  heart(cx: number, cy: number, scale: number, color: RGB) {
    this.page.drawSvgPath(HEART, { x: cx, y: cy, scale, color });
  }

  /** Draw an image filling the box, cropped to it (object-fit: cover). */
  cover(img: PDFImage, x: number, y: number, w: number, h: number) {
    const scale = Math.max(w / img.width, h / img.height);
    const dw = img.width * scale;
    const dh = img.height * scale;
    this.page.pushOperators(pushGraphicsState(), rectangle(x, y, w, h), clip(), endPath());
    this.page.drawImage(img, { x: x + (w - dw) / 2, y: y + (h - dh) / 2, width: dw, height: dh });
    this.page.pushOperators(popGraphicsState());
  }

  /** A photo (box = the photo itself) with the template's frame around it. */
  framedPhoto(img: PDFImage, x: number, yBottom: number, w: number, h: number, crop: boolean) {
    const f = this.theme.frame;
    if (f) {
      const fx = x - f.pad;
      const fy = yBottom - f.bottom;
      const fw = w + 2 * f.pad;
      const fh = h + f.pad + f.bottom;
      this.page.drawRectangle({ x: fx + 1.2, y: fy - 1.6, width: fw, height: fh, color: f.shadow });
      this.page.drawRectangle({ x: fx, y: fy, width: fw, height: fh, color: f.fill });
    }
    if (crop) this.cover(img, x, yBottom, w, h);
    else this.page.drawImage(img, { x, y: yBottom, width: w, height: h });
    if (!f) {
      this.page.drawRectangle({
        x,
        y: yBottom,
        width: w,
        height: h,
        borderColor: this.theme.rule,
        borderWidth: 0.5,
      });
    }
  }
}

/**
 * Build a memory book PDF from decrypted entries — entirely in memory, on the device.
 * Photos are loaded (downloaded + decrypted by the caller) one at a time and embedded as-is
 * (JPEG bytes are copied, never decoded), which keeps memory flat on phones.
 */
export async function buildMemoryBook(input: BookInput, deps: BookDeps): Promise<BookResult> {
  const theme = THEMES[input.template];
  const L: BookLabels = { ...DEFAULT_LABELS, ...input.labels };
  const locale = input.locale ?? 'en';
  const generatedOn = input.generatedOn ?? new Date();
  const entries = [...input.entries].sort((a, b) =>
    a.occurredOn === b.occurredOn ? a.id.localeCompare(b.id) : a.occurredOn < b.occurredOn ? -1 : 1,
  );

  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const [serif, sans, bold] = await Promise.all([
    doc.embedFont(own(deps.fonts.serif), { subset: true }),
    doc.embedFont(own(deps.fonts.sans), { subset: true }),
    doc.embedFont(own(deps.fonts.sansBold), { subset: true }),
  ]);
  doc.setTitle(input.title, { showInWindowTitleBar: true });
  doc.setCreator('Limy');
  doc.setProducer('Limy');
  doc.setCreationDate(generatedOn);
  doc.setModificationDate(generatedOn);
  doc.setLanguage(locale);

  const w = new Writer(doc, theme, !!deps.trace);
  const T = theme;
  const styles = {
    meta: { font: bold, size: 7.2, color: T.muted, lineHeight: 12 },
    title: { font: serif, size: 14.5, color: T.text, lineHeight: 19 },
    body: { font: sans, size: 9.8, color: T.text, lineHeight: 15 },
  } satisfies Record<string, Style>;

  // ---- photos (loaded lazily, embedded once) ------------------------------------
  const photosTotal = input.includePhotos ? entries.reduce((n, e) => n + e.photos.length, 0) : 0;
  const images = new Map<string, PDFImage | null>();
  let photosDone = 0;
  let skipped = 0;
  async function image(ref: string): Promise<PDFImage | null> {
    if (images.has(ref)) return images.get(ref)!;
    let img: PDFImage | null = null;
    try {
      const loaded = await deps.loadPhoto?.(ref);
      if (loaded) {
        img =
          loaded.type === 'png'
            ? await doc.embedPng(own(loaded.bytes))
            : await doc.embedJpg(own(loaded.bytes));
      }
    } catch {
      img = null;
    }
    if (!img) skipped++;
    images.set(ref, img);
    return img;
  }

  // ---- cover ----------------------------------------------------------------------
  const coverRef = input.includePhotos
    ? [...entries].reverse().find((e) => e.photos.length > 0)?.photos[0]
    : undefined;
  const coverImg = coverRef ? await image(coverRef) : null;
  w.newPage(false);
  const center = (s: Omit<Style, 'align'>): Style => ({ ...s, align: 'center' });
  if (T.id === 'polaroid') {
    const frameW = 252;
    const inner = frameW - 20;
    const fx = (PAGE.width - frameW) / 2;
    const top = PAGE.height - 78;
    const fy = top - (inner + 10 + 46);
    w.page.drawRectangle({
      x: fx + 1.5,
      y: fy - 2,
      width: frameW,
      height: inner + 56,
      color: T.frame!.shadow,
    });
    w.page.drawRectangle({ x: fx, y: fy, width: frameW, height: inner + 56, color: T.frame!.fill });
    if (coverImg) w.cover(coverImg, fx + 10, fy + 46, inner, inner);
    else {
      w.page.drawRectangle({ x: fx + 10, y: fy + 46, width: inner, height: inner, color: T.soft });
      w.heart(PAGE.width / 2, fy + 46 + inner / 2, 3.2, T.accent);
    }
    w.y = fy - 34;
    w.paragraph(input.title, center({ font: serif, size: 26, color: T.accent, lineHeight: 32 }));
    w.y -= 4;
    if (input.subtitle)
      w.paragraph(
        input.subtitle,
        center({ font: sans, size: 10.5, color: T.muted, lineHeight: 16 }),
      );
    if (input.coupleLine)
      w.paragraph(
        input.coupleLine,
        center({ font: bold, size: 9.5, color: T.text, lineHeight: 15 }),
      );
  } else {
    const top = PAGE.height - 50;
    w.page.drawRectangle({ x: MARGIN.x, y: top, width: w.cw, height: 1.2, color: T.accent });
    w.y = top - 10;
    w.line(L.coverFooter, { font: bold, size: 7.5, color: T.accent, lineHeight: 14 });
    w.y -= 14;
    if (coverImg) {
      const h = w.cw * 0.72;
      w.cover(coverImg, MARGIN.x, w.y - h, w.cw, h);
      w.y -= h + 34;
    } else {
      w.y = PAGE.height * 0.55;
    }
    w.paragraph(input.title, { font: serif, size: 28, color: T.text, lineHeight: 34 });
    w.y -= 6;
    if (input.subtitle)
      w.paragraph(input.subtitle, { font: sans, size: 11, color: T.muted, lineHeight: 17 });
    if (input.coupleLine)
      w.paragraph(input.coupleLine, { font: bold, size: 9.5, color: T.accent, lineHeight: 16 });
    w.page.drawRectangle({
      x: MARGIN.x,
      y: MARGIN.bottom - 10,
      width: w.cw,
      height: 0.6,
      color: T.rule,
    });
  }
  if (T.id === 'polaroid') {
    w.y = 44;
    w.line(L.coverFooter, center({ font: bold, size: 7, color: T.muted, lineHeight: 12 }));
  }

  // ---- dedication -----------------------------------------------------------------
  if (input.dedication?.trim()) {
    w.newPage(false);
    const msg: Style = center({ font: serif, size: 15, color: T.text, lineHeight: 23 });
    const lines = w.lines(input.dedication.trim(), msg, w.cw - 30);
    const total = 24 + lines.length * msg.lineHeight;
    w.y = PAGE.height / 2 + Math.min(total, PAGE.height - 160) / 2;
    w.line(L.forYou, center({ font: bold, size: 8.5, color: T.accent, lineHeight: 24 }));
    for (const l of lines) {
      w.ensure(msg.lineHeight);
      w.line(l, msg, MARGIN.x + 15, w.cw - 30);
    }
  }

  // ---- months & entries -------------------------------------------------------------
  const monthFmt = new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' });
  const dayFmt = new Intl.DateTimeFormat(locale, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
  const perMonth = new Map<string, number>();
  for (const e of entries)
    perMonth.set(e.occurredOn.slice(0, 7), (perMonth.get(e.occurredOn.slice(0, 7)) ?? 0) + 1);

  function monthHeader(month: string) {
    w.newPage();
    const name = monthFmt.format(dateOf(`${month}-01`));
    const label = name.charAt(0).toLocaleUpperCase(locale) + name.slice(1);
    const year = month.slice(0, 4);
    const count = L.memories(perMonth.get(month) ?? 0);
    if (T.monthHeading === 'centered') {
      w.y -= 26;
      w.line(year, center({ font: bold, size: 8.5, color: T.muted, lineHeight: 14 }));
      w.line(label, center({ font: serif, size: 30, color: T.accent, lineHeight: 38 }));
      w.line(count, center({ font: sans, size: 8.5, color: T.muted, lineHeight: 16 }));
      w.heart(PAGE.width / 2, w.y - 8, 0.55, T.soft);
      w.y -= 36;
    } else {
      w.line(year, { font: bold, size: 8, color: T.accent, lineHeight: 14 });
      w.line(label, { font: serif, size: 24, color: T.text, lineHeight: 30 });
      w.line(count, { font: sans, size: 8.5, color: T.muted, lineHeight: 14 });
      w.page.drawRectangle({ x: MARGIN.x, y: w.y - 4, width: w.cw, height: 0.8, color: T.rule });
      w.y -= 26;
    }
  }

  async function photosFor(e: BookEntry) {
    if (!input.includePhotos || e.photos.length === 0) return;
    const imgs: PDFImage[] = [];
    for (const ref of e.photos) {
      const img = await image(ref);
      photosDone++;
      if (img) imgs.push(img);
    }
    const pad = T.frame?.pad ?? 0;
    const bottom = T.frame?.bottom ?? 0;
    w.y -= 6;
    if (imgs.length === 1) {
      const img = imgs[0]!;
      const maxW = (T.frame ? w.cw * 0.86 : w.cw) - 2 * pad;
      const scale = Math.min(maxW / img.width, 250 / img.height);
      const pw = img.width * scale;
      const ph = img.height * scale;
      w.ensure(ph + pad + bottom + 12);
      const x = MARGIN.x + (w.cw - pw) / 2;
      w.framedPhoto(img, x, w.y - pad - ph, pw, ph, false);
      w.y -= ph + pad + bottom + 14;
      return;
    }
    // Rows of two, cropped to 4:3 so frames line up.
    const gap = T.frame ? 14 : 8;
    const cellW = (w.cw - gap) / 2;
    const pw = cellW - 2 * pad;
    const ph = pw * 0.75;
    for (let i = 0; i < imgs.length; i += 2) {
      w.ensure(ph + pad + bottom + 12);
      const row = imgs.slice(i, i + 2);
      const offset = row.length === 1 ? (w.cw - cellW) / 2 : 0;
      row.forEach((img, j) => {
        const x = MARGIN.x + offset + j * (cellW + gap) + pad;
        w.framedPhoto(img, x, w.y - pad - ph, pw, ph, true);
      });
      w.y -= ph + pad + bottom + (T.frame ? 14 : 8);
    }
  }

  let month = '';
  let entriesDone = 0;
  const progress = (phase: 'layout' | 'saving') =>
    deps.onProgress?.({
      phase,
      entriesDone,
      entriesTotal: entries.length,
      photosDone,
      photosTotal,
    });
  progress('layout');
  for (const e of entries) {
    if (deps.signal?.aborted) throw new BookCancelledError();
    const m = e.occurredOn.slice(0, 7);
    if (m !== month) {
      month = m;
      monthHeader(m);
    }
    const meta = [
      dayFmt.format(dateOf(e.occurredOn)),
      e.mood ? L.feeling[e.mood] : null,
      e.author ? `${L.by} ${e.author}` : null,
    ]
      .filter(Boolean)
      .join(' · ')
      .toLocaleUpperCase(locale);
    const titleLines = e.title?.trim() ? w.lines(e.title.trim(), styles.title) : [];
    // Keep the heading with at least two lines of text (or the first photo row).
    w.ensure(
      styles.meta.lineHeight +
        titleLines.length * styles.title.lineHeight +
        2 * styles.body.lineHeight +
        4,
    );
    w.line(w.clean(meta, bold), styles.meta);
    w.y -= 2;
    for (const l of titleLines) w.line(l, styles.title);
    w.y -= 2;
    if (e.body.trim()) w.paragraph(e.body.trim(), styles.body);
    await photosFor(e);
    // Separator.
    if (w.room() > 40) {
      w.y -= 10;
      if (T.frame) {
        for (const dx of [-8, 0, 8]) {
          w.page.drawCircle({ x: PAGE.width / 2 + dx, y: w.y, size: 1.3, color: T.soft });
        }
      } else {
        w.page.drawRectangle({
          x: PAGE.width / 2 - 18,
          y: w.y,
          width: 36,
          height: 0.6,
          color: T.rule,
        });
      }
      w.y -= 18;
    } else {
      w.newPage();
    }
    entriesDone++;
    progress('layout');
    await tick();
  }

  // ---- closing page -----------------------------------------------------------------
  w.newPage();
  const photoCount = images.size - skipped;
  w.y = PAGE.height / 2 + 70;
  w.heart(PAGE.width / 2, w.y, 1.4, T.accent);
  w.y -= 34;
  w.line(L.theEnd, center({ font: serif, size: 22, color: T.accent, lineHeight: 30 }));
  const stats = [L.memories(entries.length), photoCount > 0 ? L.photos(photoCount) : null]
    .filter(Boolean)
    .join(' · ');
  w.line(stats, center({ font: bold, size: 9, color: T.text, lineHeight: 22 }));
  w.paragraph(
    L.closing,
    center({ font: sans, size: 8.5, color: T.muted, lineHeight: 13 }),
    MARGIN.x + 30,
    w.cw - 60,
  );
  w.y -= 8;
  const madeOn = new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(generatedOn);
  w.line(
    `${L.madeWith} · ${madeOn}`,
    center({ font: sans, size: 8, color: T.muted, lineHeight: 12 }),
  );

  // ---- page numbers -----------------------------------------------------------------
  w.pages.forEach(({ page, numbered }, i) => {
    if (!numbered) return;
    const n = String(i + 1);
    const size = 7.5;
    page.drawText(n, {
      x: (PAGE.width - sans.widthOfTextAtSize(n, size)) / 2,
      y: 30,
      size,
      font: sans,
      color: T.muted,
    });
    w.trace?.push({ page: i + 1, text: `#${n}` });
  });

  progress('saving');
  await tick();
  const bytes = await doc.save();
  return {
    bytes,
    pageCount: doc.getPageCount(),
    entryCount: entries.length,
    photoCount,
    skippedPhotos: skipped,
    ...(w.trace ? { trace: w.trace } : {}),
  };
}
