import { describe, expect, it } from 'vitest';
import phraseFile from '../../public/phrase.json';
import { parsePhrase } from '../phrase/loadPhrase';
import { analyzeAttempt, analyzeReference } from './analyze';
import { fakePhrase, join, noise, silence, tone } from './testSignals';
import type { Clip, Phrase } from './types';

// Semitones in the middle of a·NOTH·er·HEALTH·y·DIN·ner, plus the very end.
const GOOD = [0, 1, 1, 1, 1, 5, 2, -5];

const { clip: referenceClip, bounds } = fakePhrase({ pitch: GOOD });
const shipped = parsePhrase(phraseFile);
const phrase: Phrase = {
  ...shipped,
  syllables: shipped.syllables.map((s, i) => ({ ...s, start: bounds[i], end: bounds[i + 1] })),
};
const reference = analyzeReference(referenceClip, phrase)!;

/** The learner is higher, slower, and pauses before and after speaking. */
const attempt = (pitch: number[]) => {
  const { clip } = fakePhrase({ pitch, baseHz: 200, stretch: (i) => 1.2 + 0.1 * (i % 3) });
  return analyzeAttempt(reference, join(silence(0.4), clip, silence(0.4)), phrase);
};

describe('tips', () => {
  it('has nothing to correct when the melody matches', () => {
    expect(attempt(GOOD)).toMatchObject({ ok: true, tip: { kind: 'good' } });
  });
  it('names the syllable that wrongly carries the peak', () => {
    expect(attempt([0, 1, 1, 6, 1, 0, -2, -5])).toMatchObject({ tip: { kind: 'peak', heardOn: 3 } });
  });
  it('notices a peak on the first word', () => {
    expect(attempt([0, 7, 3, 1, 1, 1, -1, -5])).toMatchObject({ tip: { kind: 'peak', heardOn: 1 } });
  });
  it('treats a question-like rise as an ending problem, not a stress problem', () => {
    expect(attempt([0, 0, 0, 0, 0, 0, 1, 7])).toMatchObject({ tip: { kind: 'direction' } });
  });
  it('notices a dip that turns back up at the end', () => {
    expect(attempt([0, 1, 1, 1, 1, 5, -3, 4])).toMatchObject({ tip: { kind: 'direction' } });
  });
  it('reports flat speech as a range problem', () => {
    expect(attempt([0, 0, 0, 0, 0, 0, 0, 0])).toMatchObject({ tip: { kind: 'range' } });
  });
  it('reports the right melody with too little movement as a range problem', () => {
    expect(attempt(GOOD.map((v) => v * 0.38))).toMatchObject({ tip: { kind: 'range' } });
  });
  it('puts the curve on the reference timeline', () => {
    const result = attempt(GOOD);
    expect(result.ok && result.curve.length).toBe(reference.pitch.length);
  });
});

describe('unusable recordings', () => {
  const problem = (clip: Clip) => analyzeAttempt(reference, clip, phrase);

  it('too short overall', () => {
    expect(problem(tone({ seconds: 0.3, hz: 150 }))).toEqual({ ok: false, problem: 'tooShort' });
  });
  it('too little speech in a long recording', () => {
    const clip = join(silence(1), tone({ seconds: 0.2, hz: 150 }), silence(1));
    expect(problem(clip)).toEqual({ ok: false, problem: 'tooShort' });
  });
  it('empty', () => expect(problem(silence(0))).toEqual({ ok: false, problem: 'tooShort' }));
  it('silent', () => expect(problem(silence(2))).toEqual({ ok: false, problem: 'silent' }));
  it('faint background noise counts as silent', () => {
    expect(problem(noise(2, 0.002))).toEqual({ ok: false, problem: 'silent' });
  });
  it('noise without a voice', () => {
    expect(problem(noise(2, 0.2))).toEqual({ ok: false, problem: 'unclear' });
  });
});

describe('analyzeReference', () => {
  it('accepts a clip that agrees with the phrase file', () => expect(reference.mismatch).toBeNull());
  it('flags a clip whose peak is not on the marked syllable', () => {
    const { clip } = fakePhrase({ pitch: [0, 7, 3, 1, 1, 2, -1, -5] });
    expect(analyzeReference(clip, phrase)!.mismatch).toEqual({ kind: 'peak', heardOn: 1 });
  });
  it('returns null for a silent clip', () => expect(analyzeReference(silence(1), phrase)).toBeNull());
});
