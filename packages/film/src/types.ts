export type Mood = 'great' | 'good' | 'okay' | 'low' | 'bad';

/** One decrypted memory. */
export interface FilmEntry {
  id: string;
  /** YYYY-MM-DD */
  occurredOn: string;
  title?: string;
  body: string;
  mood?: Mood;
  /** Shown as "— Minh" on shared films; omit for a personal film. */
  author?: string;
  /** Opaque handles passed back to `loadPhoto`, in display order. */
  photos: string[];
}

export type FilmLength = 'short' | 'medium' | 'long';
export type FilmStyle = 'film' | 'polaroid';
export type FilmShape = 'vertical' | 'square' | 'landscape';

export interface FilmLabels {
  toBeContinued: string;
  madeWith: string;
  daysTogether: (n: number) => string;
  memories: (n: number) => string;
}

export interface FilmOptions {
  title: string;
  /** e.g. "2025 – 2026" */
  subtitle?: string;
  /** e.g. "Linh & Minh" */
  names?: string;
  daysTogether?: number | null;
  length: FilmLength;
  style: FilmStyle;
  shape: FilmShape;
  music: boolean;
  locale?: string;
  /** Same seed + same memories → the same film. */
  seed?: number;
  labels?: Partial<FilmLabels>;
}

/** Ken Burns move: zoom ≥ 1 and the crop window's position within the slack (0..1). */
export interface Camera {
  zoom: number;
  x: number;
  y: number;
}

interface SceneBase {
  start: number;
  duration: number;
}
export type Scene =
  | (SceneBase & { kind: 'opening' })
  | (SceneBase & { kind: 'chapter'; period: string })
  | (SceneBase & {
      kind: 'photo';
      entryId: string;
      photo: string;
      date: string;
      caption?: string;
      author?: string;
      from: Camera;
      to: Camera;
      tilt: number;
    })
  | (SceneBase & {
      kind: 'words';
      entryId: string;
      date: string;
      title?: string;
      text: string;
      author?: string;
    })
  | (SceneBase & { kind: 'closing'; memoryCount: number });

export interface Storyboard {
  duration: number;
  /** Cross-fade between scenes, seconds. */
  fade: number;
  scenes: Scene[];
}

export interface FilmFonts {
  serif: Uint8Array;
  sans: Uint8Array;
  sansBold: Uint8Array;
}

export interface FilmProgress {
  phase: 'music' | 'frames' | 'finishing';
  framesDone: number;
  framesTotal: number;
}

export interface FilmDeps {
  fonts: FilmFonts;
  /** Download + decrypt one photo (JPEG/PNG bytes). Return null to skip it. */
  loadPhoto: (ref: string) => Promise<Uint8Array | null>;
  onProgress?: (p: FilmProgress) => void;
  signal?: { readonly aborted: boolean };
}

export interface FilmResult {
  bytes: Uint8Array;
  mimeType: string;
  extension: 'mp4' | 'webm';
  duration: number;
  width: number;
  height: number;
  scenes: number;
  hasAudio: boolean;
  skippedPhotos: number;
}

export class FilmCancelledError extends Error {
  constructor() {
    super('Film making was cancelled');
    this.name = 'FilmCancelledError';
  }
}

export class FilmUnsupportedError extends Error {
  constructor() {
    super('This browser cannot encode video');
    this.name = 'FilmUnsupportedError';
  }
}
