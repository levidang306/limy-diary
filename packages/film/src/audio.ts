import { makeScore, midiToHz, type Note } from './score.js';

export const SAMPLE_RATE = 48_000;

/** Synthetic room: stereo noise with an exponential tail (no samples to download). */
function impulse(ctx: BaseAudioContext, seconds = 3.2, decay = 3.5): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
  }
  return buf;
}

function play(ctx: OfflineAudioContext, out: AudioNode, n: Note) {
  const f = midiToHz(n.midi);
  const g = ctx.createGain();
  const pan = ctx.createStereoPanner();
  pan.pan.value = Math.max(-0.6, Math.min(0.6, (n.midi - 62) / 30));
  g.connect(pan).connect(out);
  const t = n.time;
  const oscs: OscillatorNode[] = [];
  const osc = (type: OscillatorType, freq: number, gain: number, detune = 0) => {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    o.detune.value = detune;
    const og = ctx.createGain();
    og.gain.value = gain;
    o.connect(og).connect(g);
    oscs.push(o);
  };
  let stop: number;
  switch (n.voice) {
    case 'pad': {
      osc('triangle', f, 0.5, -7);
      osc('sine', f, 0.5, 7);
      const attack = 1.4;
      const release = 2.2;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(n.velocity * 0.18, t + attack);
      g.gain.setValueAtTime(n.velocity * 0.18, t + Math.max(attack, n.length));
      g.gain.linearRampToValueAtTime(0, t + Math.max(attack, n.length) + release);
      stop = t + Math.max(attack, n.length) + release;
      break;
    }
    case 'keys': {
      // Soft electric-piano-ish: fundamental + a few decaying partials.
      osc('sine', f, 0.7);
      osc('sine', f * 2, 0.22);
      osc('sine', f * 3, 0.07);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(n.velocity * 0.32, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 2.2);
      stop = t + 2.3;
      break;
    }
    case 'bell': {
      osc('sine', f, 0.6);
      osc('sine', f * 2.76, 0.12);
      osc('triangle', f * 2, 0.08);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(n.velocity * 0.3, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0006, t + 3.2);
      stop = t + 3.3;
      break;
    }
    case 'bass': {
      osc('sine', f, 0.9);
      osc('triangle', f * 2, 0.08);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(n.velocity * 0.35, t + 0.05);
      g.gain.exponentialRampToValueAtTime(0.001, t + Math.max(1.5, n.length + 1));
      stop = t + Math.max(1.6, n.length + 1.1);
      break;
    }
  }
  for (const o of oscs) {
    o.start(t);
    o.stop(stop);
  }
}

/** Render the score to a stereo AudioBuffer, with fade-in/out matching the film. */
export async function renderMusic(duration: number, seed: number): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(2, Math.ceil(duration * SAMPLE_RATE), SAMPLE_RATE);
  const master = ctx.createGain();
  master.gain.setValueAtTime(0, 0);
  master.gain.linearRampToValueAtTime(0.9, 2);
  master.gain.setValueAtTime(0.9, Math.max(2, duration - 4));
  master.gain.linearRampToValueAtTime(0, duration);
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -18;
  comp.ratio.value = 3;
  master.connect(comp).connect(ctx.destination);

  const dry = ctx.createGain();
  dry.gain.value = 0.75;
  const wet = ctx.createGain();
  wet.gain.value = 0.45;
  const verb = ctx.createConvolver();
  verb.buffer = impulse(ctx);
  const tone = ctx.createBiquadFilter();
  tone.type = 'lowpass';
  tone.frequency.value = 5200;
  const bus = ctx.createGain();
  bus.connect(tone);
  tone.connect(dry).connect(master);
  tone.connect(verb).connect(wet).connect(master);

  for (const n of makeScore(duration, seed)) play(ctx, bus, n);
  return ctx.startRendering();
}
