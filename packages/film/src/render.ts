import { clamp, easeInOut, easeOut, lerp, rng } from './random.js';
import type { Camera, FilmLabels, FilmOptions, Scene, Storyboard } from './types.js';

export type Ctx2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
export type AnyCanvas = HTMLCanvasElement | OffscreenCanvas;
type Drawable = CanvasImageSource & { width: number; height: number };

/** A decoded photo plus a tiny copy used for the soft, blurred backdrop. */
export interface PhotoAsset {
  image: Drawable;
  small: Drawable;
}

export const FONT = {
  serif: 'LimyFilmSerif',
  sans: 'LimyFilmSans',
  bold: 'LimyFilmSansBold',
} as const;

const C = {
  night0: '#170d18',
  night1: '#2f1729',
  night2: '#5b2440',
  rose: '#c8566e',
  blush: '#f7c6cf',
  gold: '#f4c98b',
  cream: '#fff6ee',
  paper: '#fff8f1',
  ink: '#3b2f2f',
  muted: '#8a7b76',
};

export const DEFAULT_FILM_LABELS: FilmLabels = {
  toBeContinued: 'To be continued…',
  madeWith: 'Made with Limy',
  daysTogether: (n) => `${n.toLocaleString()} days together`,
  memories: (n) => `${n} ${n === 1 ? 'memory' : 'memories'}`,
};

interface Particle {
  x: number;
  y: number;
  r: number;
  speed: number;
  phase: number;
  color: string;
  alpha: number;
}

/** Draws any moment of a film's storyboard onto a 2D canvas. Pure drawing; no I/O. */
export class FilmRenderer {
  private readonly s: number;
  private readonly bokeh: Particle[];
  private readonly hearts: Particle[];
  private readonly grain: AnyCanvas;
  private readonly labels: FilmLabels;
  private readonly dateFmt: Intl.DateTimeFormat;
  private readonly monthFmt: Intl.DateTimeFormat;

  constructor(
    private readonly ctx: Ctx2D,
    readonly width: number,
    readonly height: number,
    private readonly board: Storyboard,
    private readonly options: FilmOptions,
    private readonly photo: (ref: string) => PhotoAsset | null,
    makeCanvas: (w: number, h: number) => AnyCanvas,
  ) {
    this.s = Math.min(width, height) / 1080;
    const r = rng((options.seed ?? 7) ^ 0x51ed);
    const palette = [C.blush, C.gold, C.rose, C.cream];
    this.bokeh = Array.from({ length: 34 }, () => ({
      x: r(),
      y: r(),
      r: (18 + r() * 110) * this.s,
      speed: 0.006 + r() * 0.018,
      phase: r() * Math.PI * 2,
      color: palette[Math.floor(r() * palette.length)]!,
      alpha: 0.04 + r() * 0.13,
    }));
    this.hearts = Array.from({ length: 22 }, () => ({
      x: 0.08 + r() * 0.84,
      y: r(),
      r: (10 + r() * 26) * this.s,
      speed: 0.05 + r() * 0.08,
      phase: r() * Math.PI * 2,
      color: r() < 0.5 ? C.blush : C.rose,
      alpha: 0.25 + r() * 0.45,
    }));
    // Film grain tile.
    this.grain = makeCanvas(192, 192);
    const g = this.grain.getContext('2d') as Ctx2D;
    const img = g.createImageData(192, 192);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = 128 + (r() - 0.5) * 255;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    this.labels = { ...DEFAULT_FILM_LABELS, ...options.labels };
    const locale = options.locale ?? 'en';
    this.dateFmt = new Intl.DateTimeFormat(locale, {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    });
    this.monthFmt = new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' });
  }

  /** Draw the frame at time `t` (seconds). */
  frame(t: number) {
    const { ctx, width: W, height: H } = this;
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = C.night0;
    ctx.fillRect(0, 0, W, H);
    const fade = this.board.fade;
    let light = true;
    for (const scene of this.board.scenes) {
      const local = t - scene.start;
      if (local < 0 || local >= scene.duration) continue;
      const a = scene.start === 0 ? 1 : easeInOut(local / fade);
      ctx.save();
      ctx.globalAlpha = a;
      this.scene(scene, local, t);
      ctx.restore();
      if (a > 0.5) light = scene.kind === 'words';
    }
    this.overlays(t, light);
    // Fade up from black, and to black at the very end.
    const edge = Math.min(clamp(t / 0.9), clamp((this.board.duration - t) / 1.6));
    if (edge < 1) {
      ctx.globalAlpha = 1 - easeInOut(edge);
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, W, H);
    }
    ctx.restore();
  }

  // ---- scenes ---------------------------------------------------------------------

  private scene(scene: Scene, local: number, t: number) {
    switch (scene.kind) {
      case 'opening':
        return this.opening(local, t);
      case 'chapter':
        return this.chapter(scene.period, local, scene.duration, t);
      case 'photo':
        return this.options.style === 'polaroid'
          ? this.polaroid(scene, local, t)
          : this.filmPhoto(scene, local);
      case 'words':
        return this.words(scene, local);
      case 'closing':
        return this.closing(scene.memoryCount, local, t);
    }
  }

  private night(t: number, warmth = 1) {
    const { ctx, width: W, height: H } = this;
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, C.night0);
    g.addColorStop(0.55, C.night1);
    g.addColorStop(1, C.night2);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    // A soft rose glow breathing near the bottom.
    const glow = ctx.createRadialGradient(
      W * 0.5,
      H * 1.05,
      0,
      W * 0.5,
      H * 1.05,
      Math.max(W, H) * 0.75,
    );
    glow.addColorStop(0, `rgba(200, 86, 110, ${0.42 * warmth + Math.sin(t * 0.6) * 0.04})`);
    glow.addColorStop(1, 'rgba(200, 86, 110, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);
    this.drawBokeh(t);
  }

  private drawBokeh(t: number) {
    const { ctx, width: W, height: H } = this;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (const p of this.bokeh) {
      const y = (((p.y - t * p.speed) % 1) + 1) % 1;
      const x = p.x + Math.sin(t * 0.3 + p.phase) * 0.015;
      const g = ctx.createRadialGradient(x * W, y * H, 0, x * W, y * H, p.r);
      const a = p.alpha * (0.75 + 0.25 * Math.sin(t * 0.9 + p.phase));
      g.addColorStop(0, hexA(p.color, a));
      g.addColorStop(0.6, hexA(p.color, a * 0.55));
      g.addColorStop(1, hexA(p.color, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x * W, y * H, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private opening(local: number, t: number) {
    const { ctx, width: W, height: H, s } = this;
    this.night(t);
    const o = this.options;
    const cy = H * 0.47;
    if (o.names) {
      this.text(o.names.toUpperCase(), W / 2, cy - 150 * s, {
        font: `600 ${30 * s}px "${FONT.bold}"`,
        color: C.blush,
        alpha: fadeIn(local, 0.4, 1.1),
        spacing: 0.32,
      });
    }
    const rise = (1 - easeOut((local - 0.8) / 1.4)) * 26 * s;
    const lines = this.wrap(o.title, `600 ${92 * s}px "${FONT.serif}"`, W * 0.84, 3);
    const lh = 104 * s;
    const top = cy - ((lines.length - 1) * lh) / 2;
    ctx.save();
    ctx.shadowColor = 'rgba(200, 86, 110, 0.55)';
    ctx.shadowBlur = 40 * s;
    lines.forEach((l, i) =>
      this.text(l, W / 2, top + i * lh + rise, {
        font: `600 ${92 * s}px "${FONT.serif}"`,
        color: C.cream,
        alpha: fadeIn(local, 0.8, 1.4),
      }),
    );
    ctx.restore();
    const below = top + (lines.length - 1) * lh + 95 * s;
    this.heartStroke(W / 2, below, 34 * s, easeInOut((local - 1.6) / 1.6), C.rose);
    if (o.subtitle) {
      this.text(o.subtitle, W / 2, below + 90 * s, {
        font: `400 ${34 * s}px "${FONT.sans}"`,
        color: 'rgba(255, 246, 238, 0.78)',
        alpha: fadeIn(local, 2.2, 0.9),
      });
    }
  }

  private chapter(period: string, local: number, duration: number, t: number) {
    const { width: W, height: H, s } = this;
    this.night(t, 0.8);
    const out = clamp((duration - local) / 0.7);
    const isYear = period.length === 4;
    const big = isYear ? period : capitalize(this.monthFmt.format(utc(`${period}-01`)));
    if (!isYear) {
      this.text(period.slice(0, 4), W / 2, H / 2 - 108 * s, {
        font: `600 ${30 * s}px "${FONT.bold}"`,
        color: C.blush,
        alpha: Math.min(fadeIn(local, 0.2, 0.7), out),
        spacing: 0.4,
      });
    }
    this.text(big, W / 2, H / 2 + (1 - easeOut(local / 1.2)) * 18 * s, {
      font: `600 ${(isYear ? 150 : 120) * s}px "${FONT.serif}"`,
      color: C.cream,
      alpha: Math.min(fadeIn(local, 0.35, 0.9), out),
    });
    this.ctx.save();
    this.ctx.globalAlpha *= Math.min(fadeIn(local, 0.8, 0.8), out);
    this.heart(W / 2, H / 2 + 105 * s, 16 * s, C.rose);
    this.ctx.restore();
  }

  private crop(img: Drawable, cam: Camera, w: number, h: number) {
    const base = Math.max(w / img.width, h / img.height);
    const dw = img.width * base * cam.zoom;
    const dh = img.height * base * cam.zoom;
    return { x: -(dw - w) * cam.x, y: -(dh - h) * cam.y, w: dw, h: dh };
  }

  private cameraAt(scene: Extract<Scene, { kind: 'photo' }>, local: number): Camera {
    const e = easeInOut(local / scene.duration);
    return {
      zoom: lerp(scene.from.zoom, scene.to.zoom, e),
      x: lerp(scene.from.x, scene.to.x, e),
      y: lerp(scene.from.y, scene.to.y, e),
    };
  }

  private filmPhoto(scene: Extract<Scene, { kind: 'photo' }>, local: number) {
    const { ctx, width: W, height: H, s } = this;
    const asset = this.photo(scene.photo);
    if (!asset) return this.night(scene.start + local);
    const r = this.crop(asset.image, this.cameraAt(scene, local), W, H);
    ctx.drawImage(asset.image, r.x, r.y, r.w, r.h);
    // Warm, soft grade.
    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    ctx.fillStyle = 'rgba(255, 168, 128, 0.28)';
    ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'source-over';
    // Scrim for the caption.
    const g = ctx.createLinearGradient(0, H * 0.52, 0, H);
    g.addColorStop(0, 'rgba(23, 13, 24, 0)');
    g.addColorStop(1, 'rgba(23, 13, 24, 0.72)');
    ctx.fillStyle = g;
    ctx.fillRect(0, H * 0.52, W, H * 0.48);
    ctx.restore();
    this.caption(scene, local, W * 0.08, H - 120 * s, W * 0.84, C.cream, C.blush, 'left');
  }

  private polaroid(scene: Extract<Scene, { kind: 'photo' }>, local: number, t: number) {
    const { ctx, width: W, height: H, s } = this;
    const asset = this.photo(scene.photo);
    if (!asset) return this.night(t);
    // Backdrop: the same photo, hugely softened (a tiny copy scaled up), dimmed and warmed.
    const bg = this.crop(asset.small, { zoom: 1.15, x: 0.5, y: 0.5 }, W, H);
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(asset.small, bg.x, bg.y, bg.w, bg.h);
    ctx.fillStyle = 'rgba(30, 14, 24, 0.42)';
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
    this.drawBokeh(t);

    // The photo window follows the photo's own shape (within limits) so little is cropped away;
    // the card then shrinks if needed to sit comfortably inside the frame.
    const ratio = 1 / clamp(asset.image.width / asset.image.height, 0.8, 1.4); // height / width
    const cardFor = (w: number) => w * (0.055 + 0.89 * ratio + 0.26);
    let cardW = Math.min(W * 0.78, H * 0.8);
    if (cardFor(cardW) > H * 0.82) cardW *= (H * 0.82) / cardFor(cardW);
    const pad = cardW * 0.055;
    const photoW = cardW - pad * 2;
    const photoH = photoW * ratio;
    const strip = cardW * 0.26;
    const cardH = pad + photoH + strip;
    const enter = easeOut(local / 1.1);
    const cx = W / 2;
    const cy = H * (W > H ? 0.5 : 0.47) + (1 - enter) * 40 * s;
    const rot = (scene.tilt * lerp(1.4, 1, enter) * Math.PI) / 180;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.scale(lerp(0.95, 1, enter), lerp(0.95, 1, enter));
    ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
    ctx.shadowBlur = 50 * s;
    ctx.shadowOffsetY = 22 * s;
    ctx.fillStyle = '#fffdf9';
    ctx.fillRect(-cardW / 2, -cardH / 2, cardW, cardH);
    ctx.shadowColor = 'transparent';
    // Photo window with a gentle Ken Burns inside.
    const px = -cardW / 2 + pad;
    const py = -cardH / 2 + pad;
    const cam = this.cameraAt(scene, local);
    const r = this.crop(asset.image, { ...cam, zoom: 1 + (cam.zoom - 1) * 0.6 }, photoW, photoH);
    ctx.save();
    ctx.beginPath();
    ctx.rect(px, py, photoW, photoH);
    ctx.clip();
    ctx.drawImage(asset.image, px + r.x, py + r.y, r.w, r.h);
    ctx.globalCompositeOperation = 'soft-light';
    ctx.fillStyle = 'rgba(255, 170, 130, 0.22)';
    ctx.fillRect(px, py, photoW, photoH);
    ctx.restore();
    // Caption on the white strip, like ink on a polaroid.
    const textAlpha = fadeIn(local, 0.7, 0.8) * clamp((scene.duration - local) / 0.6);
    const capY = py + photoH + strip * 0.42;
    if (scene.caption) {
      const line = this.wrap(scene.caption, `600 ${44 * s}px "${FONT.serif}"`, photoW, 1)[0] ?? '';
      this.text(line, 0, capY, {
        font: `600 ${44 * s}px "${FONT.serif}"`,
        color: C.ink,
        alpha: textAlpha,
      });
    }
    const meta = [this.dateFmt.format(utc(scene.date)), scene.author ? `— ${scene.author}` : null]
      .filter(Boolean)
      .join('  ');
    this.text(meta.toUpperCase(), 0, capY + (scene.caption ? 58 : 10) * s, {
      font: `600 ${22 * s}px "${FONT.bold}"`,
      color: C.rose,
      alpha: textAlpha,
      spacing: 0.18,
    });
    ctx.restore();
  }

  private caption(
    scene: Extract<Scene, { kind: 'photo' }>,
    local: number,
    x: number,
    bottom: number,
    width: number,
    color: string,
    accent: string,
    align: CanvasTextAlign,
  ) {
    const { s } = this;
    const alpha = fadeIn(local, 0.55, 0.9) * clamp((scene.duration - local) / 0.6);
    const rise = (1 - easeOut((local - 0.55) / 1.2)) * 16 * s;
    const font = `600 ${66 * s}px "${FONT.serif}"`;
    const lines = scene.caption ? this.wrap(scene.caption, font, width, 2) : [];
    let y = bottom - lines.length * 76 * s - (scene.author ? 46 * s : 0) + rise;
    this.text(this.dateFmt.format(utc(scene.date)).toUpperCase(), x, y - 26 * s, {
      font: `600 ${27 * s}px "${FONT.bold}"`,
      color: accent,
      alpha,
      spacing: 0.22,
      align,
    });
    for (const l of lines) {
      y += 76 * s;
      this.ctx.save();
      this.ctx.shadowColor = 'rgba(0,0,0,0.35)';
      this.ctx.shadowBlur = 18 * s;
      this.text(l, x, y - 10 * s, { font, color, alpha, align });
      this.ctx.restore();
    }
    if (scene.author) {
      this.text(`— ${scene.author}`, x, y + 44 * s, {
        font: `400 ${30 * s}px "${FONT.sans}"`,
        color: 'rgba(255, 246, 238, 0.8)',
        alpha,
        align,
      });
    }
  }

  private words(scene: Extract<Scene, { kind: 'words' }>, local: number) {
    const { ctx, width: W, height: H, s } = this;
    ctx.fillStyle = C.paper;
    ctx.fillRect(0, 0, W, H);
    for (const [x, y, a] of [
      [0.1, 0.12, 0.5],
      [0.95, 0.9, 0.45],
    ] as const) {
      const g = ctx.createRadialGradient(x * W, y * H, 0, x * W, y * H, Math.max(W, H) * 0.6);
      g.addColorStop(0, `rgba(247, 198, 207, ${a})`);
      g.addColorStop(1, 'rgba(247, 198, 207, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }
    const out = clamp((scene.duration - local) / 0.6);
    const size = scene.text.length > 110 ? 50 : scene.text.length > 60 ? 58 : 68;
    const font = `600 ${size * s}px "${FONT.serif}"`;
    const lines = this.wrap(scene.text, font, W * 0.78, 6);
    const lh = size * 1.32 * s;
    const top = H / 2 - ((lines.length - 1) * lh) / 2;
    this.text('“', W / 2, top - 70 * s, {
      font: `600 ${170 * s}px "${FONT.serif}"`,
      color: 'rgba(200, 86, 110, 0.28)',
      alpha: Math.min(fadeIn(local, 0.1, 0.8), out),
    });
    lines.forEach((l, i) =>
      this.text(l, W / 2, top + i * lh, {
        font,
        color: C.ink,
        alpha: Math.min(fadeIn(local, 0.35 + i * 0.22, 0.8), out),
      }),
    );
    const metaY = top + (lines.length - 1) * lh + 95 * s;
    const meta = [this.dateFmt.format(utc(scene.date)), scene.author ? `— ${scene.author}` : null]
      .filter(Boolean)
      .join('   ');
    this.text(meta.toUpperCase(), W / 2, metaY, {
      font: `600 ${24 * s}px "${FONT.bold}"`,
      color: C.rose,
      alpha: Math.min(fadeIn(local, 0.9 + lines.length * 0.2, 0.8), out),
      spacing: 0.2,
    });
  }

  private closing(memoryCount: number, local: number, t: number) {
    const { ctx, width: W, height: H, s } = this;
    this.night(t, 1.2);
    // Hearts drifting up.
    for (const p of this.hearts) {
      const y = 1.1 - ((p.y + local * p.speed) % 1.2);
      const x = p.x + Math.sin(local * 0.8 + p.phase) * 0.02;
      ctx.save();
      ctx.globalAlpha *= p.alpha * fadeIn(local, 0.3, 1.5);
      this.heart(x * W, y * H, p.r, p.color);
      ctx.restore();
    }
    const o = this.options;
    const cy = H * 0.46;
    ctx.save();
    ctx.shadowColor = 'rgba(200, 86, 110, 0.6)';
    ctx.shadowBlur = 40 * s;
    this.text(this.labels.toBeContinued, W / 2, cy, {
      font: `600 ${86 * s}px "${FONT.serif}"`,
      color: C.cream,
      alpha: fadeIn(local, 0.4, 1.2),
    });
    ctx.restore();
    let y = cy + 100 * s;
    if (o.names) {
      this.text(o.names.toUpperCase(), W / 2, y, {
        font: `600 ${30 * s}px "${FONT.bold}"`,
        color: C.blush,
        alpha: fadeIn(local, 1.2, 0.9),
        spacing: 0.3,
      });
      y += 60 * s;
    }
    const facts = [
      o.daysTogether ? this.labels.daysTogether(o.daysTogether) : null,
      this.labels.memories(memoryCount),
    ]
      .filter(Boolean)
      .join('  ·  ');
    this.text(facts, W / 2, y, {
      font: `400 ${30 * s}px "${FONT.sans}"`,
      color: 'rgba(255, 246, 238, 0.8)',
      alpha: fadeIn(local, 1.8, 0.9),
    });
    this.text(this.labels.madeWith, W / 2, H - 90 * s, {
      font: `600 ${20 * s}px "${FONT.bold}"`,
      color: 'rgba(255, 246, 238, 0.55)',
      alpha: fadeIn(local, 2.4, 0.9),
      spacing: 0.3,
    });
  }

  // ---- overlays -------------------------------------------------------------------

  private overlays(t: number, light: boolean) {
    const { ctx, width: W, height: H } = this;
    ctx.save();
    // Warm light leak drifting across.
    const lx = W * (0.5 + 0.55 * Math.sin(t * 0.21));
    const ly = H * (0.25 + 0.3 * Math.cos(t * 0.17));
    const leak = ctx.createRadialGradient(lx, ly, 0, lx, ly, Math.max(W, H) * 0.6);
    leak.addColorStop(0, `rgba(255, 176, 120, ${light ? 0.1 : 0.16})`);
    leak.addColorStop(1, 'rgba(255, 176, 120, 0)');
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = leak;
    ctx.fillRect(0, 0, W, H);
    // Vignette.
    ctx.globalCompositeOperation = 'source-over';
    const v = ctx.createRadialGradient(
      W / 2,
      H / 2,
      Math.min(W, H) * 0.35,
      W / 2,
      H / 2,
      Math.hypot(W, H) * 0.62,
    );
    v.addColorStop(0, 'rgba(20, 8, 14, 0)');
    v.addColorStop(1, `rgba(20, 8, 14, ${light ? 0.22 : 0.5})`);
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, W, H);
    // Grain.
    const pattern = ctx.createPattern(this.grain as CanvasImageSource, 'repeat');
    if (pattern) {
      const f = Math.floor(t * 30);
      ctx.globalCompositeOperation = 'overlay';
      ctx.globalAlpha = light ? 0.05 : 0.08;
      ctx.translate((f * 73) % 192, (f * 151) % 192);
      ctx.fillStyle = pattern;
      ctx.fillRect(-192, -192, W + 384, H + 384);
    }
    ctx.restore();
  }

  // ---- helpers --------------------------------------------------------------------

  private text(
    str: string,
    x: number,
    y: number,
    o: { font: string; color: string; alpha?: number; spacing?: number; align?: CanvasTextAlign },
  ) {
    const { ctx } = this;
    if (!str || (o.alpha ?? 1) <= 0) return;
    ctx.save();
    ctx.globalAlpha *= o.alpha ?? 1;
    ctx.font = o.font;
    ctx.fillStyle = o.color;
    ctx.textAlign = o.align ?? 'center';
    ctx.textBaseline = 'middle';
    if ('letterSpacing' in ctx) {
      const px = parseFloat(o.font.split(' ')[1] ?? '16');
      (ctx as unknown as { letterSpacing: string }).letterSpacing = o.spacing
        ? `${(o.spacing * px).toFixed(1)}px`
        : '0px';
    }
    ctx.fillText(str, x, y);
    ctx.restore();
  }

  /** Greedy word wrap with canvas metrics; the last allowed line ends with … if cut. */
  wrap(str: string, font: string, maxWidth: number, maxLines: number): string[] {
    const { ctx } = this;
    ctx.save();
    ctx.font = font;
    const words = str.replace(/\s+/g, ' ').trim().split(' ');
    const lines: string[] = [];
    let line = '';
    for (const w of words) {
      const cand = line ? `${line} ${w}` : w;
      if (ctx.measureText(cand).width <= maxWidth || !line) line = cand;
      else {
        lines.push(line);
        line = w;
      }
    }
    if (line) lines.push(line);
    if (lines.length > maxLines) {
      const kept = lines.slice(0, maxLines);
      let last = `${kept[maxLines - 1]}…`;
      while (ctx.measureText(last).width > maxWidth && last.length > 2)
        last = `${last.slice(0, -2)}…`;
      kept[maxLines - 1] = last;
      ctx.restore();
      return kept;
    }
    ctx.restore();
    return lines;
  }

  private heartPath(x: number, y: number, size: number) {
    const { ctx } = this;
    ctx.beginPath();
    ctx.moveTo(x, y + size * 0.35);
    ctx.bezierCurveTo(
      x - size * 1.3,
      y - size * 0.45,
      x - size * 0.55,
      y - size * 1.25,
      x,
      y - size * 0.55,
    );
    ctx.bezierCurveTo(
      x + size * 0.55,
      y - size * 1.25,
      x + size * 1.3,
      y - size * 0.45,
      x,
      y + size * 0.35,
    );
    ctx.closePath();
  }

  private heart(x: number, y: number, size: number, color: string) {
    this.heartPath(x, y, size);
    this.ctx.fillStyle = color;
    this.ctx.fill();
  }

  /** A heart outline drawn progressively (0..1), then gently filled. */
  private heartStroke(x: number, y: number, size: number, progress: number, color: string) {
    if (progress <= 0) return;
    const { ctx, s } = this;
    ctx.save();
    this.heartPath(x, y, size);
    const len = size * 7.2;
    ctx.setLineDash([len, len]);
    ctx.lineDashOffset = len * (1 - clamp(progress));
    ctx.lineWidth = 3 * s;
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    ctx.stroke();
    if (progress > 0.85) {
      ctx.globalAlpha *= (progress - 0.85) / 0.15;
      ctx.fillStyle = color;
      ctx.fill();
    }
    ctx.restore();
  }
}

function fadeIn(local: number, delay: number, dur: number) {
  return easeInOut((local - delay) / dur);
}

function utc(day: string) {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y!, m! - 1, d!));
}

function capitalize(s: string) {
  return s.charAt(0).toLocaleUpperCase() + s.slice(1);
}

function hexA(hex: string, a: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a.toFixed(3)})`;
}
