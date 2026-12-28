import type { Clip } from './types';

/**
 * Pitch and speech-sound analysis share one time grid: frame i is centred on
 * i * HOP_SECONDS. That lets a DTW path found on sounds be applied to pitch.
 */
export const HOP_SECONDS = 0.01;

export const frameCount = ({ samples, sampleRate }: Clip): number =>
  Math.floor(samples.length / (sampleRate * HOP_SECONDS)) + 1;

export const frameTime = (index: number): number => index * HOP_SECONDS;

/** Copies the window centred on frame `index` into `out`, with zeros past the clip's edges. */
export function readFrame({ samples, sampleRate }: Clip, index: number, out: Float32Array): void {
  const start = Math.round(index * HOP_SECONDS * sampleRate) - (out.length >> 1);
  for (let i = 0; i < out.length; i++) out[i] = samples[start + i] ?? 0;
}

export function rms(frame: Float32Array): number {
  let sum = 0;
  for (const x of frame) sum += x * x;
  return Math.sqrt(sum / frame.length);
}
