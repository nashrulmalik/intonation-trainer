import { expect, it } from 'vitest';
import { syllableLevels } from './syllables';

it('gives one typical level per syllable, and null for unvoiced ones', () => {
  const phrase = {
    text: 'x',
    stressedSyllable: 0,
    finalDirection: 'fall' as const,
    syllables: [
      { label: 'a', start: 0, end: 0.03 },
      { label: 'b', start: 0.03, end: 0.05 },
      { label: 'c', start: 0.05, end: 0.07 },
    ],
  };
  expect(syllableLevels([1, 2, 9, null, null, null, 4], phrase)).toEqual([2, null, 4]);
});
