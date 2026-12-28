import { HOP_SECONDS } from './frames';
import { voicedValues } from './semitones';
import type { Contour, Phrase } from './types';

/**
 * First guesses, to be tuned with real learners. All pitch values are in semitones.
 * Each problem's severity is scaled so that 1 means "just worth mentioning".
 */
export const THRESHOLDS = {
  /** Another syllable must be this much higher than the stressed one. */
  peakMargin: 1.5,
  /** The peak may spill this far past the stressed syllable, as it does in real speech. */
  peakToleranceSeconds: 0.05,
  /** The ending must move at least this far in the right direction... */
  finalMove: 1.5,
  /** ...and must not turn back the other way by this much. */
  finalWrongMove: 2,
  /** The learner's range must be at least this share of the reference's. */
  rangeShare: 0.5,
  /** Below this range the "peak" is only noise, so nothing else is judged. */
  flatRange: 2,
} as const;

/** A level counts only if held for this many frames, so one bad frame cannot win. */
const HELD_FRAMES = 3;
/** How much of the ending is averaged to find where the pitch finishes. */
const TAIL_FRAMES = 5;

export type Tip =
  | { kind: 'range' }
  | { kind: 'peak'; heardOn: number }
  | { kind: 'direction' }
  | { kind: 'good' };

const ascending = (values: number[]) => [...values].sort((a, b) => a - b);
const heldHigh = (values: number[]) => ascending(values).at(-HELD_FRAMES);
const heldLow = (values: number[]) => ascending(values).at(HELD_FRAMES - 1);

/**
 * Highest to lowest held pitch. Not a percentile range: in a phrase this short the
 * final fall is only about a tenth of the frames, and percentiles would cut it off.
 */
export function pitchRange(contour: Contour): number {
  const values = voicedValues(contour);
  return values.length < HELD_FRAMES ? 0 : heldHigh(values)! - heldLow(values)!;
}

const between = (contour: Contour, from: number, to: number) =>
  voicedValues(contour.slice(Math.max(0, Math.round(from / HOP_SECONDS)), Math.round(to / HOP_SECONDS)));

export function directionSeverity(contour: Contour, phrase: Phrase): number {
  const from = phrase.syllables[phrase.stressedSyllable].start;
  const ending = between(contour, from, Infinity);
  if (ending.length < TAIL_FRAMES + HELD_FRAMES) return 0; // Too little to judge fairly.

  const tail = ending.slice(-TAIL_FRAMES).reduce((a, b) => a + b, 0) / TAIL_FRAMES;
  const fallen = heldHigh(ending)! - tail;
  const risen = tail - heldLow(ending)!;
  const [right, wrong] = phrase.finalDirection === 'fall' ? [fallen, risen] : [risen, fallen];

  const missing =
    right < THRESHOLDS.finalMove ? 1 + (THRESHOLDS.finalMove - right) / THRESHOLDS.finalMove : 0;
  return Math.max(missing, wrong / THRESHOLDS.finalWrongMove);
}

function findPeak(contour: Contour, phrase: Phrase, directionIsWrong: boolean) {
  const { syllables, stressedSyllable } = phrase;
  const stressed = syllables[stressedSyllable];
  const zoneStart = stressed.start - THRESHOLDS.peakToleranceSeconds;
  const zoneEnd = stressed.end + THRESHOLDS.peakToleranceSeconds;
  const stressedLevel = heldHigh(between(contour, zoneStart, zoneEnd));
  if (stressedLevel === undefined) return null;

  // A rising ending makes the last syllable the highest. That is about the ending, not stress.
  const skipLast = phrase.finalDirection === 'rise' || directionIsWrong;
  let highest: { syllable: number; level: number } | null = null;
  syllables.forEach(({ start, end }, i) => {
    if (i === stressedSyllable || (skipLast && i === syllables.length - 1)) return;
    const values =
      i < stressedSyllable
        ? between(contour, start, Math.min(end, zoneStart))
        : between(contour, Math.max(start, zoneEnd), end);
    const level = heldHigh(values);
    if (level !== undefined && (!highest || level > highest.level)) highest = { syllable: i, level };
  });
  const rival = highest as { syllable: number; level: number } | null;
  return rival && { heardOn: rival.syllable, severity: (rival.level - stressedLevel) / THRESHOLDS.peakMargin };
}

/** Picks the one biggest problem. Both curves must be on the reference's timeline. */
export function chooseTip(reference: Contour, learner: Contour, phrase: Phrase): Tip {
  const range = pitchRange(learner);
  const needed = pitchRange(reference) * THRESHOLDS.rangeShare;
  if (range < needed && range < THRESHOLDS.flatRange) return { kind: 'range' };

  const direction = directionSeverity(learner, phrase);
  const peak = findPeak(learner, phrase, direction >= 1);

  const problems: { severity: number; tip: Tip }[] = [
    { severity: direction, tip: { kind: 'direction' } },
    { severity: range < needed ? needed / range : 0, tip: { kind: 'range' } },
  ];
  // Listed first, so the stressed syllable wins a tie.
  if (peak) problems.unshift({ severity: peak.severity, tip: { kind: 'peak', heardOn: peak.heardOn } });

  const worst = problems.reduce((a, b) => (b.severity > a.severity ? b : a));
  return worst.severity >= 1 ? worst.tip : { kind: 'good' };
}
