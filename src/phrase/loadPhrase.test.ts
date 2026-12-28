import { describe, expect, it } from 'vitest';
import phraseFile from '../../public/phrase.json';
import { parsePhrase } from './loadPhrase';

const valid = () => structuredClone(phraseFile) as Record<string, any>;

describe('parsePhrase', () => {
  it('accepts the shipped phrase file, stressed on DIN', () => {
    const phrase = parsePhrase(valid());
    expect(phrase.syllables).toHaveLength(7);
    expect(phrase.syllables[phrase.stressedSyllable].label).toBe('DIN');
  });

  it.each<[string, (p: Record<string, any>) => void, RegExp]>([
    ['stress index out of range', (p) => (p.stressedSyllable = 7), /0 to 6/],
    ['unknown direction', (p) => (p.finalDirection = 'down'), /finalDirection/],
    ['timing as text', (p) => (p.syllables[1].start = '0.1'), /Syllable 1.*seconds/],
    ['reversed timing', (p) => (p.syllables[2].end = 0.1), /end after it starts/],
    ['overlapping syllables', (p) => (p.syllables[3].start = 0.3), /before the previous/],
    ['no syllables', (p) => (p.syllables = []), /non-empty/],
  ])('explains: %s', (_name, breakIt, message) => {
    const phrase = valid();
    breakIt(phrase);
    expect(() => parsePhrase(phrase)).toThrow(message);
  });

  it('rejects a non-object', () => expect(() => parsePhrase([])).toThrow(/object/));
});
