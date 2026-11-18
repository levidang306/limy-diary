export type TemplateId = 'polaroid' | 'classic';
export type Mood = 'great' | 'good' | 'okay' | 'low' | 'bad';

/** One decrypted diary entry, ready for the book. */
export interface BookEntry {
  id: string;
  /** YYYY-MM-DD */
  occurredOn: string;
  title?: string;
  body: string;
  mood?: Mood;
  /** Shown as "by …" (shared books); omit for a single-author book. */
  author?: string;
  /** Opaque handles passed back to `loadPhoto`, in display order. */
  photos: string[];
}

export interface BookLabels {
  forYou: string;
  theEnd: string;
  closing: string;
  madeWith: string;
  by: string;
  coverFooter: string;
  feeling: Record<Mood, string>;
  memories: (n: number) => string;
  photos: (n: number) => string;
}

export interface BookInput {
  template: TemplateId;
  title: string;
  /** e.g. the period: "2025 – 2026". */
  subtitle?: string;
  /** e.g. "Linh & Minh · 523 days together". */
  coupleLine?: string;
  /** Optional dedication page. */
  dedication?: string;
  entries: BookEntry[];
  includePhotos: boolean;
  /** BCP 47 locale for dates (default "en"). */
  locale?: string;
  generatedOn?: Date;
  labels?: Partial<BookLabels>;
}

export interface BookFonts {
  /** Headings (Fraunces SemiBold in the app). Must cover the book's language, e.g. Vietnamese. */
  serif: Uint8Array;
  /** Body text (Be Vietnam Pro Regular). */
  sans: Uint8Array;
  /** Labels (Be Vietnam Pro SemiBold). */
  sansBold: Uint8Array;
}

export interface LoadedPhoto {
  bytes: Uint8Array;
  type: 'jpeg' | 'png';
}

export interface BookProgress {
  phase: 'layout' | 'saving';
  entriesDone: number;
  entriesTotal: number;
  photosDone: number;
  photosTotal: number;
}

export interface BookDeps {
  fonts: BookFonts;
  /** Download + decrypt one photo. Return null to skip it (e.g. it failed to decrypt). */
  loadPhoto?: (ref: string) => Promise<LoadedPhoto | null>;
  onProgress?: (p: BookProgress) => void;
  /** Set `aborted` to stop between entries (throws `BookCancelledError`). */
  signal?: { readonly aborted: boolean };
  /** Record every text run drawn (tests, debugging). */
  trace?: boolean;
}

export interface BookResult {
  bytes: Uint8Array;
  pageCount: number;
  entryCount: number;
  photoCount: number;
  skippedPhotos: number;
  trace?: { page: number; text: string }[];
}

export class BookCancelledError extends Error {
  constructor() {
    super('Book generation was cancelled');
    this.name = 'BookCancelledError';
  }
}
