import { describe, expect, it } from 'vitest';
import { alignClips, speechRange, warpContour } from './align';
import { dtw } from './dtw';
import { extractPitch } from './pitch';
import { fakePhrase, join, noise, silence, tone } from './testSignals';
import type { Clip } from './types';

const PEAK_ON_DIN = [0, 1, 1, 1, 1, 5, 2, -5];
const PEAK_ON_HEALTH = [0, 1, 1, 6, 1, 0, -2, -5];

const analyse = (clip: Clip) => {
  const pitch = extractPitch(clip);
  return { clip, pitch, range: speechRange(clip, pitch)! };
};

function warpOnto(reference: Clip, user: Clip) {
  const r = analyse(reference);
  const u = analyse(user);
  const path = alignClips(r.clip, r.range, u.clip, u.range);
  return { path, warped: warpContour(u.pitch, path, r.pitch.length), reference: r.pitch };
}

describe('dtw', () => {
  const seq = (...v: number[]) => v.map((x) => [x]);

  it('matches identical sequences one to one', () => {
    expect(dtw(seq(1, 5, 2), seq(1, 5, 2))).toEqual([[0, 0], [1, 1], [2, 2]]);
  });
  it('holds one side when the other is longer', () => {
    expect(dtw(seq(0, 9), seq(0, 0, 0, 9))).toEqual([[0, 0], [0, 1], [0, 2], [1, 3]]);
  });
  it('returns an empty path for empty input', () => expect(dtw([], seq(1))).toEqual([]));
});

describe('speechRange', () => {
  it('ignores a click and silence before the speech', () => {
    const click = noise(0.02, 0.9);
    const clip = join(silence(0.2), click, silence(0.3), tone({ seconds: 0.5, hz: 150 }), silence(0.4));
    const range = speechRange(clip, extractPitch(clip))!;
    expect(Math.abs(range.start - 52)).toBeLessThan(5);
    expect(Math.abs(range.end - 102)).toBeLessThan(5);
  });
  it('returns null when nothing is voiced', () => {
    expect(speechRange(silence(1), extractPitch(silence(1)))).toBeNull();
  });
});

describe('alignment by speech sound', () => {
  const reference = fakePhrase({ pitch: PEAK_ON_DIN });

  it('matches syllables of a slower, higher, unevenly timed speaker', () => {
    const user = fakePhrase({ pitch: PEAK_ON_DIN, baseHz: 210, stretch: (i) => (i % 2 ? 1.7 : 1.2) });
    const { path } = warpOnto(reference.clip, join(silence(0.5), user.clip, silence(0.5)));
    for (let s = 1; s < 7; s++) {
      const refFrame = Math.round(reference.bounds[s] * 100);
      const matched = path.filter(([r]) => r === refFrame).map(([, u]) => u);
      const expected = 50 + user.bounds[s] * 100;
      expect(Math.min(...matched.map((u) => Math.abs(u - expected)))).toBeLessThan(5);
    }
  });

  it('keeps a peak on the wrong syllable where the learner put it', () => {
    const user = fakePhrase({ pitch: PEAK_ON_HEALTH, baseHz: 210, stretch: () => 1.4 });
    const { warped } = warpOnto(reference.clip, user.clip);
    const peak = warped.reduce<number>((best, v, i) => ((v ?? -99) > (warped[best] ?? -99) ? i : best), 0);
    // HEALTH runs from 0.42 to 0.67 s in the reference; DIN starts at 0.80 s.
    expect(peak / 100).toBeGreaterThan(0.45);
    expect(peak / 100).toBeLessThan(0.65);
  });
});

describe('warpContour', () => {
  it('takes the median of repeats and keeps gaps', () => {
    const path: [number, number][] = [[0, 0], [0, 1], [0, 2], [1, 3], [2, 4]];
    expect(warpContour([1, 2, 9, null, 4], path, 4)).toEqual([2, null, 4, null]);
  });
});
