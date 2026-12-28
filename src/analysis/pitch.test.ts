import { describe, expect, it } from 'vitest';
import { detectPitch, dropShortRuns, extractPitch, smooth, voicedRuns } from './pitch';
import { fixOctaveJumps } from './octave';
import { median, toSemitones, voicedValues } from './semitones';
import { glide, join, noise, silence, tone, vowel } from './testSignals';

const firstAndLast = (values: number[]) => [values[2], values[values.length - 3]];

describe('extractPitch', () => {
  it.each([90, 130, 220, 400])('gives a flat curve at 0 for a flat %i Hz tone', (hz) => {
    const values = voicedValues(extractPitch(tone({ seconds: 0.6, hz })));
    expect(values.length).toBeGreaterThan(50);
    for (const v of values) expect(Math.abs(v)).toBeLessThan(0.3);
  });

  it('follows a one-octave rise', () => {
    const [first, last] = firstAndLast(
      voicedValues(extractPitch(tone({ seconds: 1, hz: glide(120, 240, 1) }))),
    );
    expect(last - first).toBeGreaterThan(10.5);
    expect(last - first).toBeLessThan(12.5);
  });

  it('follows a one-octave fall', () => {
    const [first, last] = firstAndLast(
      voicedValues(extractPitch(tone({ seconds: 1, hz: glide(240, 120, 1) }))),
    );
    expect(last - first).toBeLessThan(-10.5);
    expect(last - first).toBeGreaterThan(-12.5);
  });

  it.each([110, 200])('keeps fast movements in a voice around %i Hz', (hz) => {
    // 7 semitones up and back down, each in 150 ms: a about as fast as a voice can move.
    const peak = 1.5 * hz;
    const up = tone({ seconds: 0.15, hz: glide(hz, peak, 0.15), harmonics: vowel(600, 1900) });
    const down = tone({ seconds: 0.15, hz: glide(peak, hz, 0.15), harmonics: vowel(600, 1900) });
    const voiced = voicedValues(extractPitch(join(up, down)));
    expect(voiced.length).toBeGreaterThanOrEqual(24);
    expect(Math.max(...voiced) - Math.min(...voiced)).toBeGreaterThan(5);
  });

  it('gives low and high voices the same curve', () => {
    const low = extractPitch(tone({ seconds: 0.8, hz: glide(100, 150, 0.8) }));
    const high = extractPitch(tone({ seconds: 0.8, hz: glide(200, 300, 0.8) }));
    for (let i = 5; i < 75; i++) expect(low[i]!).toBeCloseTo(high[i]!, 0);
  });

  it('leaves a gap where there is silence', () => {
    const beep = tone({ seconds: 0.3, hz: 150 });
    const curve = extractPitch(join(beep, silence(0.3), beep));
    expect(curve.slice(35, 55).every((v) => v === null)).toBe(true);
    expect(voicedRuns(curve)).toHaveLength(2);
  });

  it('finds no pitch in silence or noise', () => {
    expect(voicedValues(extractPitch(silence(1)))).toEqual([]);
    expect(voicedValues(extractPitch(noise(1, 0.2)))).toEqual([]);
  });

  it('ignores a tone that is far quieter than the speech', () => {
    const curve = detectPitch(join(tone({ seconds: 0.3, hz: 150 }), tone({ seconds: 0.3, hz: 150, level: 0.005 })));
    expect(voicedValues(curve.slice(35))).toEqual([]);
  });
});

describe('fixOctaveJumps', () => {
  const fix = (hz: (number | null)[]) => fixOctaveJumps(hz, 70, 500);
  const steady = Array.from({ length: 40 }, (_, i) => 180 - i);

  it('repairs doubled and halved stretches', () => {
    const broken = steady.map((v, i) => (i >= 8 && i < 14 ? v * 2 : i >= 25 && i < 30 ? v / 2 : v));
    fix(broken).forEach((v, i) => expect(v).toBeCloseTo(steady[i]));
  });

  it('repairs an error at the very end', () => {
    const broken = steady.map((v, i) => (i >= 34 ? v * 2 : v));
    fix(broken).forEach((v, i) => expect(v).toBeCloseTo(steady[i]));
  });

  it('leaves a genuine wide, smooth fall alone', () => {
    const fall = Array.from({ length: 50 }, (_, i) => 380 * 2 ** (-i / 30));
    expect(fix(fall)).toEqual(fall);
  });

  it('leaves a genuine step across a pause alone', () => {
    const step = [...Array(20).fill(240), ...Array(10).fill(null), ...Array(20).fill(140)];
    expect(fix(step)).toEqual(step);
  });

  it('handles a contour with no voiced frames', () => {
    expect(fix([null, null])).toEqual([null, null]);
  });
});

describe('helpers', () => {
  it('converts to semitones from the median', () => {
    expect(toSemitones([100, null, 200, 400])).toEqual([-12, null, 0, 12]);
  });
  it('takes the median of an even count', () => expect(median([4, 1, 3, 2])).toBe(2.5));
  it('drops short runs', () => {
    expect(dropShortRuns([1, null, 2, 2, 2], 3)).toEqual([null, null, 2, 2, 2]);
  });
  it('smooths a spike without closing gaps', () => {
    expect(smooth([1, 1, 9, 1, 1, null, 5], 5)).toEqual([1, 1, 1, 1, 1, null, 5]);
  });
});
