import { alignClips, speechRange, warpContour } from './align';
import type { Range } from './align';
import { rms } from './frames';
import { extractPitch, PITCH } from './pitch';
import { voicedValues } from './semitones';
import { chooseTip } from './tip';
import type { Tip } from './tip';
import type { Clip, Contour, Phrase } from './types';

const MIN_SECONDS = 0.5;
/** The learner must voice at least this share of what the reference does. */
const MIN_VOICED_SHARE = 0.35;

export interface Reference {
  clip: Clip;
  pitch: Contour;
  range: Range;
  /** Set when the clip disagrees with phrase.json, which would make tips misleading. */
  mismatch: Exclude<Tip, { kind: 'good' }> | null;
}

export type RecordingProblem = 'tooShort' | 'silent' | 'unclear';

export type Attempt =
  | { ok: true; curve: Contour; tip: Tip }
  | { ok: false; problem: RecordingProblem };

/** Returns null when no speech can be found in the clip. */
export function analyzeReference(clip: Clip, phrase: Phrase): Reference | null {
  const pitch = extractPitch(clip);
  const range = speechRange(clip, pitch);
  if (!range) return null;
  const self = chooseTip(pitch, pitch, phrase);
  return { clip, pitch, range, mismatch: self.kind === 'good' ? null : self };
}

export function analyzeAttempt(reference: Reference, clip: Clip, phrase: Phrase): Attempt {
  if (clip.samples.length < clip.sampleRate * MIN_SECONDS) return { ok: false, problem: 'tooShort' };

  const pitch = extractPitch(clip);
  const range = speechRange(clip, pitch);
  if (!range) {
    return { ok: false, problem: isSilent(clip) ? 'silent' : 'unclear' };
  }
  const voiced = voicedValues(pitch).length;
  if (voiced < voicedValues(reference.pitch).length * MIN_VOICED_SHARE) {
    return { ok: false, problem: 'tooShort' };
  }

  const path = alignClips(reference.clip, reference.range, clip, range);
  const curve = warpContour(pitch, path, reference.pitch.length);
  return { ok: true, curve, tip: chooseTip(reference.pitch, curve, phrase) };
}

/** True if no 50 ms stretch is loud enough to be speech. */
function isSilent({ samples, sampleRate }: Clip): boolean {
  const size = Math.round(sampleRate * PITCH.windowSeconds);
  for (let i = 0; i < samples.length; i += size) {
    if (rms(samples.subarray(i, i + size)) >= PITCH.minLevel * 2) return false;
  }
  return true;
}
