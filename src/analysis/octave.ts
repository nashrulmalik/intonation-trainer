import { median, semitonesBetween, voicedValues } from './semitones';
import type { Contour } from './types';

/** Cost of moving one frame by an octave. Higher = trust the detector more. */
const SHIFT_COST = 0.5;
/** Weak pull towards the speaker's median, per semitone. Too weak to cause a shift alone. */
const MEDIAN_PULL = 0.03;
/** Jumps matter less across a pause: weight = 1 / (1 + gapFrames / GAP_SOFTENING). */
const GAP_SOFTENING = 5;

const FACTORS = [1, 0.5, 2];

/**
 * Pitch detectors sometimes report half or double the true pitch. For each voiced
 * frame, consider the pitch as detected, an octave down and an octave up, then pick
 * the smoothest overall path (dynamic programming), with a charge for every shift.
 */
export function fixOctaveJumps(hz: Contour, minHz: number, maxHz: number): Contour {
  const voiced = hz.flatMap((v, index) => (v === null ? [] : [{ index, hz: v }]));
  if (voiced.length === 0) return [...hz];
  const centre = median(voicedValues(hz));

  let costs = FACTORS.map(() => 0);
  const cameFrom: number[][] = [];

  voiced.forEach((frame, n) => {
    const previous = voiced[n - 1];
    const back: number[] = [];
    costs = FACTORS.map((factor, k) => {
      const value = frame.hz * factor;
      if (factor !== 1 && (value < minHz || value > maxHz)) {
        back[k] = 0;
        return Infinity;
      }
      const own =
        (factor === 1 ? 0 : SHIFT_COST) + MEDIAN_PULL * Math.abs(semitonesBetween(centre, value));
      if (!previous) return own;

      const jumpWeight = 1 / (1 + (frame.index - previous.index - 1) / GAP_SOFTENING);
      let best = Infinity;
      back[k] = 0;
      FACTORS.forEach((previousFactor, j) => {
        const jump = Math.abs(semitonesBetween(previous.hz * previousFactor, value));
        const total = costs[j] + jump * jumpWeight;
        if (total < best) {
          best = total;
          back[k] = j;
        }
      });
      return best + own;
    });
    cameFrom.push(back);
  });

  const fixed = [...hz];
  let k = costs.indexOf(Math.min(...costs));
  for (let n = voiced.length - 1; n >= 0; n--) {
    fixed[voiced[n].index] = voiced[n].hz * FACTORS[k];
    k = cameFrom[n][k];
  }
  return fixed;
}
