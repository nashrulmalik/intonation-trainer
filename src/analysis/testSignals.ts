import type { Clip } from './types';

/** Synthetic signals for tests. No randomness, so that failures are repeatable. */
export const SAMPLE_RATE = 16000;

type Curve = (seconds: number) => number;
const asCurve = (v: number | Curve): Curve => (typeof v === 'function' ? v : () => v);

export interface ToneOptions {
  seconds: number;
  hz: number | Curve;
  level?: number | Curve;
  /** Relative strength of each harmonic. Changing this over time changes the "vowel". */
  harmonics?: (seconds: number) => number[];
}

export function tone({ seconds, hz, level = 0.3, harmonics = () => [1, 0.5, 0.25] }: ToneOptions): Clip {
  const samples = new Float32Array(Math.round(seconds * SAMPLE_RATE));
  const pitch = asCurve(hz);
  const loudness = asCurve(level);
  let phase = 0;
  for (let i = 0; i < samples.length; i++) {
    const t = i / SAMPLE_RATE;
    phase += (2 * Math.PI * pitch(t)) / SAMPLE_RATE;
    const parts = harmonics(t);
    let sum = 0;
    parts.forEach((a, h) => (sum += a * Math.sin(phase * (h + 1))));
    samples[i] = loudness(t) * sum;
  }
  return { samples, sampleRate: SAMPLE_RATE };
}

/** A pitch glide that is linear in semitones. */
export const glide =
  (fromHz: number, toHz: number, seconds: number): Curve =>
  (t) =>
    fromHz * (toHz / fromHz) ** (t / seconds);

export const silence = (seconds: number): Clip => ({
  samples: new Float32Array(Math.round(seconds * SAMPLE_RATE)),
  sampleRate: SAMPLE_RATE,
});

export function noise(seconds: number, level: number): Clip {
  const clip = silence(seconds);
  let seed = 1;
  for (let i = 0; i < clip.samples.length; i++) {
    seed = (seed * 48271) % 2147483647;
    clip.samples[i] = level * ((2 * seed) / 2147483647 - 1);
  }
  return clip;
}

export function join(...clips: Clip[]): Clip {
  const samples = new Float32Array(clips.reduce((n, c) => n + c.samples.length, 0));
  let offset = 0;
  for (const clip of clips) {
    samples.set(clip.samples, offset);
    offset += clip.samples.length;
  }
  return { samples, sampleRate: SAMPLE_RATE };
}
