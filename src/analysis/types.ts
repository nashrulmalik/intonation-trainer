export interface Syllable {
  label: string;
  /** Seconds from the start of the reference clip. */
  start: number;
  end: number;
}

export type Direction = 'fall' | 'rise';

export interface Phrase {
  text: string;
  /** The syllable that should be highest in pitch. Index into `syllables`, from 0. */
  peakSyllable: number;
  finalDirection: Direction;
  syllables: Syllable[];
}

/** Mono audio samples in the range -1..1. */
export interface Clip {
  samples: Float32Array;
  sampleRate: number;
}

/** One value per analysis frame; null where speech is unvoiced or unclear. */
export type Contour = (number | null)[];
