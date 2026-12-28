import { HOP_SECONDS } from './frames';
import { median, voicedValues } from './semitones';
import type { Contour, Phrase } from './types';

/** Typical pitch of each syllable in semitones, or null where none of it is voiced. */
export function syllableLevels(contour: Contour, phrase: Phrase): (number | null)[] {
  return phrase.syllables.map(({ start, end }) => {
    const values = voicedValues(
      contour.slice(Math.round(start / HOP_SECONDS), Math.round(end / HOP_SECONDS)),
    );
    return values.length ? median(values) : null;
  });
}
