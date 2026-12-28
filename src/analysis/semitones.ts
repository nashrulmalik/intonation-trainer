import type { Contour } from './types';

export function median(values: number[]): number {
  if (values.length === 0) return NaN;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export const semitonesBetween = (fromHz: number, toHz: number): number =>
  12 * Math.log2(toHz / fromHz);

export const voicedValues = (contour: Contour): number[] =>
  contour.filter((v): v is number => v !== null);

/** Converts Hz to semitones above or below this speaker's own median pitch. */
export function toSemitones(hz: Contour): Contour {
  const centre = median(voicedValues(hz));
  return hz.map((v) => (v === null ? null : semitonesBetween(centre, v)));
}
