import { dtw } from './dtw';
import type { WarpPath } from './dtw';
import { frameCount, readFrame, rms } from './frames';
import { normalizeFeatures, soundFeatures } from './mfcc';
import { median, voicedValues } from './semitones';
import type { Clip, Contour } from './types';

/** Around the voiced part, keep neighbouring frames at least this loud (share of loudest). */
const EDGE_LEVEL = 0.1;
const LEVEL_WINDOW_SECONDS = 0.025;

export interface Range {
  start: number;
  /** Exclusive. */
  end: number;
}

/**
 * Where the speech is. Starts from the voiced frames, so that a tap or click before
 * speaking is not mistaken for speech, then grows outwards while the sound stays loud.
 */
export function speechRange(clip: Clip, pitch: Contour): Range | null {
  const first = pitch.findIndex((v) => v !== null);
  if (first < 0) return null;
  const last = pitch.findLastIndex((v) => v !== null);

  const window = new Float32Array(Math.round(clip.sampleRate * LEVEL_WINDOW_SECONDS));
  const levels = Array.from({ length: frameCount(clip) }, (_, i) => {
    readFrame(clip, i, window);
    return rms(window);
  });
  const loudest = levels.slice(first, last + 1).reduce((a, b) => Math.max(a, b), 0);

  let start = first;
  let end = last + 1;
  while (start > 0 && levels[start - 1] >= loudest * EDGE_LEVEL) start--;
  while (end < levels.length && levels[end] >= loudest * EDGE_LEVEL) end++;
  return { start, end };
}

/**
 * Matches learner frames to reference frames by speech sound, not by pitch.
 * Matching on pitch would stretch a peak on the wrong syllable until it lined up
 * with the reference peak, which would hide the very mistake we want to show.
 */
export function alignClips(reference: Clip, refRange: Range, user: Clip, userRange: Range): WarpPath {
  const features = (clip: Clip, { start, end }: Range) =>
    normalizeFeatures(soundFeatures(clip).slice(start, end));
  return dtw(features(reference, refRange), features(user, userRange)).map(([r, u]) => [
    r + refRange.start,
    u + userRange.start,
  ]);
}

/** Moves the learner's curve onto the reference's timeline. Gaps stay gaps. */
export function warpContour(user: Contour, path: WarpPath, length: number): Contour {
  const matches: Contour[] = Array.from({ length }, () => []);
  for (const [r, u] of path) matches[r].push(user[u]);
  return matches.map((values) => {
    const voiced = voicedValues(values);
    return voiced.length > 0 && voiced.length * 2 >= values.length ? median(voiced) : null;
  });
}
