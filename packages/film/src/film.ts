import {
  AudioBufferSource,
  BufferTarget,
  CanvasSource,
  Mp4OutputFormat,
  Output,
  Quality,
  WebMOutputFormat,
  canEncodeAudio,
  canEncodeVideo,
} from 'mediabunny';

import { renderMusic, SAMPLE_RATE } from './audio.js';
import { hash } from './random.js';
import { FONT, FilmRenderer, type AnyCanvas, type Ctx2D, type PhotoAsset } from './render.js';
import { makeStoryboard } from './storyboard.js';
import {
  FilmCancelledError,
  FilmUnsupportedError,
  type FilmDeps,
  type FilmEntry,
  type FilmFonts,
  type FilmOptions,
  type FilmResult,
  type FilmShape,
} from './types.js';

export const FPS = 30;
export const SHAPES: Record<FilmShape, { width: number; height: number }> = {
  vertical: { width: 1080, height: 1920 },
  square: { width: 1080, height: 1080 },
  landscape: { width: 1920, height: 1080 },
};

const AUDIO_QUALITY = () => new Quality({ bitrate: 160e3 });
const yieldToUi = () => new Promise<void>((r) => setTimeout(r, 0));

export function makeCanvas(w: number, h: number): AnyCanvas {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/** True when this browser can encode video at all (WebCodecs). */
export function canMakeFilms(): boolean {
  return typeof VideoEncoder !== 'undefined' && typeof OfflineAudioContext !== 'undefined';
}

interface Plan {
  container: 'mp4' | 'webm';
  video: 'avc' | 'vp9' | 'vp8';
  audio: 'aac' | 'opus' | null;
}

/** MP4 (H.264 + AAC) where possible; WebM (VP9/VP8 + Opus) otherwise, so the music survives. */
async function choosePlan(width: number, height: number, wantAudio: boolean): Promise<Plan | null> {
  const video = (codec: 'avc' | 'vp9' | 'vp8') => canEncodeVideo(codec, { width, height });
  const audio = (codec: 'aac' | 'opus') =>
    wantAudio
      ? canEncodeAudio(codec, {
          numberOfChannels: 2,
          sampleRate: SAMPLE_RATE,
          quality: AUDIO_QUALITY(),
        })
      : Promise.resolve(false);
  const avc = await video('avc');
  if (avc && (await audio('aac'))) return { container: 'mp4', video: 'avc', audio: 'aac' };
  if (avc && !wantAudio) return { container: 'mp4', video: 'avc', audio: null };
  for (const vp of ['vp9', 'vp8'] as const) {
    if (await video(vp))
      return { container: 'webm', video: vp, audio: (await audio('opus')) ? 'opus' : null };
  }
  return avc ? { container: 'mp4', video: 'avc', audio: null } : null;
}

async function loadFonts(fonts: FilmFonts) {
  const faces = [
    new FontFace(FONT.serif, fonts.serif as Uint8Array<ArrayBuffer>),
    new FontFace(FONT.sans, fonts.sans as Uint8Array<ArrayBuffer>),
    new FontFace(FONT.bold, fonts.sansBold as Uint8Array<ArrayBuffer>),
  ];
  await Promise.all(faces.map((f) => f.load()));
  for (const f of faces) document.fonts.add(f);
}

/** Decode a photo, downscaled to what the film needs, plus a tiny copy for blurred backdrops. */
async function decode(bytes: Uint8Array, maxSide: number): Promise<PhotoAsset> {
  const bmp = await createImageBitmap(new Blob([bytes as Uint8Array<ArrayBuffer>]));
  const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  let image: PhotoAsset['image'] = bmp;
  if (scale < 1) {
    const c = makeCanvas(Math.round(bmp.width * scale), Math.round(bmp.height * scale));
    const g = c.getContext('2d') as Ctx2D;
    g.imageSmoothingQuality = 'high';
    g.drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close();
    image = c;
  }
  const k = 36 / Math.max(image.width, image.height);
  const small = makeCanvas(
    Math.max(1, Math.round(image.width * k)),
    Math.max(1, Math.round(image.height * k)),
  );
  (small.getContext('2d') as Ctx2D).drawImage(image, 0, 0, small.width, small.height);
  return { image, small };
}

function sliceAudio(buf: AudioBuffer, from: number, to: number): AudioBuffer {
  const a = Math.floor(from * buf.sampleRate);
  const b = Math.min(buf.length, Math.floor(to * buf.sampleRate));
  const out = new AudioBuffer({
    length: Math.max(1, b - a),
    numberOfChannels: buf.numberOfChannels,
    sampleRate: buf.sampleRate,
  });
  for (let ch = 0; ch < buf.numberOfChannels; ch++)
    out.copyToChannel(buf.getChannelData(ch).subarray(a, b), ch);
  return out;
}

/**
 * Make a memory film from decrypted memories — storyboard, music, every frame and the encoding
 * all happen in this browser tab. Photos are decoded just before their scene and released after.
 */
export async function makeMemoryFilm(
  entries: FilmEntry[],
  options: FilmOptions,
  deps: FilmDeps,
): Promise<FilmResult> {
  if (!canMakeFilms()) throw new FilmUnsupportedError();
  const { width, height } = SHAPES[options.shape];
  const seed = options.seed ?? hash(entries.map((e) => e.id).join());
  const board = makeStoryboard(entries, { ...options, seed });
  const plan = await choosePlan(width, height, options.music);
  if (!plan) throw new FilmUnsupportedError();

  const framesTotal = Math.ceil(board.duration * FPS);
  const progress = (phase: 'music' | 'frames' | 'finishing', framesDone = 0) =>
    deps.onProgress?.({ phase, framesDone, framesTotal });

  progress('music');
  const [music] = await Promise.all([
    plan.audio ? renderMusic(board.duration, seed) : Promise.resolve(null),
    loadFonts(deps.fonts),
  ]);

  // Photos: a small sliding window around the playhead.
  const maxSide = Math.round(Math.max(width, height) * 1.25);
  const loaded = new Map<string, PhotoAsset | null>();
  const pending = new Map<string, Promise<void>>();
  let skipped = 0;
  const photoScenes = board.scenes.filter((s) => s.kind === 'photo');
  const ensure = async (t: number) => {
    const want = photoScenes.filter((s) => s.start <= t + 4 && s.start + s.duration >= t - 0.1);
    for (const s of want) {
      if (loaded.has(s.photo) || pending.has(s.photo)) continue;
      pending.set(
        s.photo,
        (async () => {
          let asset: PhotoAsset | null = null;
          try {
            const bytes = await deps.loadPhoto(s.photo);
            if (bytes) asset = await decode(bytes, maxSide);
          } catch {
            asset = null;
          }
          if (!asset) skipped++;
          loaded.set(s.photo, asset);
          pending.delete(s.photo);
        })(),
      );
    }
    // Only block on photos that are on screen now.
    await Promise.all(
      want
        .filter((s) => s.start <= t + 0.05)
        .map((s) => pending.get(s.photo))
        .filter(Boolean),
    );
    // Release photos whose scenes are over (unless another scene still uses them).
    for (const [ref, asset] of loaded) {
      const stillNeeded = photoScenes.some(
        (s) => s.photo === ref && s.start + s.duration >= t - 0.1,
      );
      if (!stillNeeded) {
        if (asset && 'close' in asset.image) (asset.image as ImageBitmap).close();
        loaded.delete(ref);
      }
    }
  };

  const canvas = makeCanvas(width, height);
  const ctx = canvas.getContext('2d', { alpha: false }) as Ctx2D;
  const renderer = new FilmRenderer(
    ctx,
    width,
    height,
    board,
    { ...options, seed },
    (ref) => loaded.get(ref) ?? null,
    makeCanvas,
  );

  const output = new Output({
    format:
      plan.container === 'mp4'
        ? new Mp4OutputFormat({ fastStart: 'in-memory' })
        : new WebMOutputFormat(),
    target: new BufferTarget(),
  });
  const video = new CanvasSource(canvas, {
    codec: plan.video,
    quality: new Quality('high'),
    keyFrameInterval: 2,
  });
  output.addVideoTrack(video, { frameRate: FPS });
  const audio =
    plan.audio && music
      ? new AudioBufferSource({ codec: plan.audio, quality: AUDIO_QUALITY() })
      : null;
  if (audio) output.addAudioTrack(audio);
  await output.start();

  let audioUntil = 0;
  try {
    for (let i = 0; i < framesTotal; i++) {
      if (deps.signal?.aborted) throw new FilmCancelledError();
      const t = i / FPS;
      await ensure(t);
      renderer.frame(t);
      await video.add(t, 1 / FPS);
      // Interleave audio in one-second chunks, a little ahead of the video.
      while (audio && music && audioUntil < Math.min(t + 2, board.duration)) {
        const next = Math.min(audioUntil + 1, board.duration);
        await audio.add(sliceAudio(music, audioUntil, next));
        audioUntil = next;
      }
      if (i % 6 === 0) {
        progress('frames', i);
        await yieldToUi();
      }
    }
    while (audio && music && audioUntil < board.duration) {
      const next = Math.min(audioUntil + 1, board.duration);
      await audio.add(sliceAudio(music, audioUntil, next));
      audioUntil = next;
    }
    progress('finishing', framesTotal);
    await output.finalize();
  } catch (e) {
    if (output.state !== 'finalized' && output.state !== 'canceled')
      await output.cancel().catch(() => undefined);
    throw e;
  } finally {
    for (const asset of loaded.values()) {
      if (asset && 'close' in asset.image) (asset.image as ImageBitmap).close();
    }
    loaded.clear();
  }

  const buffer = output.target.buffer;
  if (!buffer) throw new Error('The film could not be finished');
  return {
    bytes: new Uint8Array(buffer),
    mimeType: plan.container === 'mp4' ? 'video/mp4' : 'video/webm',
    extension: plan.container,
    duration: board.duration,
    width,
    height,
    scenes: board.scenes.length,
    hasAudio: !!audio,
    skippedPhotos: skipped,
  };
}
