import { rng } from './random.js';

export type Voice = 'pad' | 'keys' | 'bell' | 'bass';
export interface Note {
  /** Start, seconds. */
  time: number;
  /** MIDI note number. */
  midi: number;
  /** Seconds the note is held (decay continues after). */
  length: number;
  /** 0..1 */
  velocity: number;
  voice: Voice;
}

export const midiToHz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

/** I – V – vi – IV in F major (F, C/E, Dm, B♭): warm, tender, familiar. */
const PROGRESSION: { bass: number; chord: number[] }[] = [
  { bass: 41, chord: [53, 57, 60] }, // F  : F3 A3 C4
  { bass: 40, chord: [52, 55, 60] }, // C/E: E3 G3 C4
  { bass: 38, chord: [50, 53, 57] }, // Dm : D3 F3 A3
  { bass: 46, chord: [50, 53, 58] }, // B♭ : D3 F3 B♭3
];
const PENTATONIC = [65, 67, 69, 72, 74, 77, 79, 81]; // F major pentatonic, upper register

/**
 * A gentle piano-and-pad score that fits `duration` seconds exactly, generated on the device
 * (no licensed music, nothing downloaded). Deterministic for a given seed.
 */
export function makeScore(duration: number, seed = 1, bpm = 66): Note[] {
  const r = rng(seed);
  const beat = 60 / bpm;
  const bar = beat * 4;
  const notes: Note[] = [];
  const end = duration - 3.5; // leave room for the final chord to ring out
  let b = 0;
  for (let t = 0; t + bar <= end; t += bar, b++) {
    const { bass, chord } = PROGRESSION[b % PROGRESSION.length]!;
    // Pad holds the whole bar (overlapping slightly for a seamless swell).
    for (const m of chord)
      notes.push({ time: t, midi: m, length: bar * 1.05, velocity: 0.32, voice: 'pad' });
    if (b >= 1)
      notes.push({ time: t, midi: bass, length: bar * 0.9, velocity: 0.5, voice: 'bass' });
    // Broken-chord piano from bar 2: root+12, fifth, third+12, fifth — eighth notes, softly.
    if (b >= 1) {
      const pattern = [
        chord[0]! + 12,
        chord[2]!,
        chord[1]! + 12,
        chord[2]!,
        chord[0]! + 12,
        chord[2]! + 12,
        chord[1]! + 12,
        chord[2]!,
      ];
      pattern.forEach((m, i) =>
        notes.push({
          time: t + (i * beat) / 2,
          midi: m,
          length: beat * 0.9,
          velocity: (i % 4 === 0 ? 0.42 : 0.28) + r() * 0.06,
          voice: 'keys',
        }),
      );
    }
    // A sparse bell melody from bar 3, drawn from the pentatonic scale near the chord.
    if (b >= 2) {
      for (let i = 0; i < 4; i += 2) {
        if (r() < 0.62) {
          const m = PENTATONIC[Math.floor(r() * PENTATONIC.length)]!;
          notes.push({
            time: t + i * beat + (r() < 0.3 ? beat / 2 : 0),
            midi: m,
            length: beat * 1.5,
            velocity: 0.22 + r() * 0.1,
            voice: 'bell',
          });
        }
      }
    }
  }
  // Final F(add9) chord, ringing to the end.
  const last = Math.max(0, Math.min(b * bar, duration - 4));
  for (const m of [41, 53, 57, 60, 67, 72]) {
    notes.push({
      time: last,
      midi: m,
      length: duration - last,
      velocity: m < 50 ? 0.4 : 0.3,
      voice: m < 50 ? 'bass' : m > 64 ? 'bell' : 'pad',
    });
  }
  return notes.filter((n) => n.time < duration).sort((a, z) => a.time - z.time);
}
