import type { Clip } from './types';

/** Synthetic signals for tests. No randomness, so that failures are repeatable. */
export const SAMPLE_RATE = 16000;

type Curve = (seconds: number) => number;
const asCurve = (v: number | Curve): Curve => (typeof v === 'function' ? v : () => v);

export interface ToneOptions {
  seconds: number;
  hz: number | Curve;
  level?: number | Curve;
  /** Strength of each harmonic for the current pitch. This is what makes a "vowel". */
  harmonics?: (hz: number) => number[];
}

export function tone({ seconds, hz, level = 0.3, harmonics = () => [1, 0.5, 0.25] }: ToneOptions): Clip {
  const samples = new Float32Array(Math.round(seconds * SAMPLE_RATE));
  const pitch = asCurve(hz);
  const loudness = asCurve(level);
  let phase = 0;
  for (let i = 0; i < samples.length; i++) {
    const t = i / SAMPLE_RATE;
    const f0 = pitch(t);
    phase += (2 * Math.PI * f0) / SAMPLE_RATE;
    const parts = harmonics(f0);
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

/** Two resonances over a strong low end, as in a real vowel, whatever the pitch. */
export const vowel =
  (f1: number, f2: number) =>
  (hz: number): number[] =>
    Array.from({ length: Math.floor(4000 / hz) }, (_, h) => {
      const f = (h + 1) * hz;
      const voice = 0.05 + 0.35 * Math.exp(-f / 300);
      return voice + Math.exp(-(((f - f1) / 150) ** 2)) + 0.6 * Math.exp(-(((f - f2) / 250) ** 2));
    });

/** Seven different sounds standing in for the syllables of "another healthy dinner". */
const SYLLABLES = [
  { seconds: 0.1, sound: vowel(500, 1500) },
  { seconds: 0.2, sound: vowel(750, 1100) },
  { seconds: 0.12, sound: vowel(480, 1350) },
  { seconds: 0.25, sound: vowel(600, 1900) },
  { seconds: 0.13, sound: vowel(300, 2300) },
  { seconds: 0.25, sound: vowel(420, 2000) },
  { seconds: 0.25, sound: vowel(470, 1300) },
];

/**
 * A stand-in for the whole phrase. `pitch` gives semitones at the middle of each
 * syllable plus one value for the very end (8 numbers); `stretch` lengthens each syllable.
 */
export function fakePhrase({
  pitch,
  baseHz = 130,
  stretch = () => 1,
}: {
  pitch: number[];
  baseHz?: number;
  stretch?: (syllable: number) => number;
}): { clip: Clip; bounds: number[] } {
  const bounds = [0];
  SYLLABLES.forEach(({ seconds }, i) => bounds.push(bounds[i] + seconds * stretch(i)));
  const points = SYLLABLES.map((_, i) => (bounds[i] + bounds[i + 1]) / 2).concat(bounds[7]);

  const hzAt = (t: number) => {
    const next = points.findIndex((p) => p >= t);
    if (next === 0) return baseHz * 2 ** (pitch[0] / 12);
    const i = next < 0 ? points.length - 1 : next;
    const share = (t - points[i - 1]) / (points[i] - points[i - 1]);
    const semitones = pitch[i - 1] + (pitch[i] - pitch[i - 1]) * Math.min(1, share);
    return baseHz * 2 ** (semitones / 12);
  };

  const clips = SYLLABLES.map(({ sound }, i) => {
    const length = bounds[i + 1] - bounds[i];
    return tone({
      seconds: length,
      hz: (t) => hzAt(bounds[i] + t),
      level: (t) => 0.15 * Math.min(1, t / 0.01, (length - t) / 0.01),
      harmonics: sound,
    });
  });
  return { clip: join(...clips), bounds };
}
