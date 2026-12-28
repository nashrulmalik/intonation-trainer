import type { Phrase, Syllable } from '../analysis/types';

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** Validates the hand-edited phrase file. Throws an error that says what to fix. */
export function parsePhrase(data: unknown): Phrase {
  if (!isObject(data)) throw new Error('The file must contain one JSON object.');
  const { text, stressedSyllable, finalDirection, syllables } = data;

  if (typeof text !== 'string' || !text.trim()) throw new Error('"text" must be a non-empty string.');
  if (finalDirection !== 'fall' && finalDirection !== 'rise') {
    throw new Error('"finalDirection" must be "fall" or "rise".');
  }
  if (!Array.isArray(syllables) || syllables.length === 0) {
    throw new Error('"syllables" must be a non-empty list.');
  }

  let previousEnd = 0;
  const parsed = syllables.map((s: unknown, i): Syllable => {
    const where = `Syllable ${i} (counting from 0)`;
    if (!isObject(s) || typeof s.label !== 'string' || !s.label.trim()) {
      throw new Error(`${where} needs a "label".`);
    }
    const { label, start, end } = s;
    if (!Number.isFinite(start) || !Number.isFinite(end)) {
      throw new Error(`${where} "${label}" needs "start" and "end" in seconds.`);
    }
    if ((end as number) <= (start as number)) {
      throw new Error(`${where} "${label}" must end after it starts.`);
    }
    if ((start as number) < previousEnd) {
      throw new Error(`${where} "${label}" starts before the previous syllable ends.`);
    }
    previousEnd = end as number;
    return { label, start: start as number, end: end as number };
  });

  if (
    !Number.isInteger(stressedSyllable) ||
    (stressedSyllable as number) < 0 ||
    (stressedSyllable as number) >= parsed.length
  ) {
    throw new Error(`"stressedSyllable" must be a whole number from 0 to ${parsed.length - 1}.`);
  }

  return { text, stressedSyllable: stressedSyllable as number, finalDirection, syllables: parsed };
}

export async function loadPhrase(url: string): Promise<Phrase> {
  try {
    const response = await fetch(url, { cache: 'no-cache' });
    if (!response.ok) throw new Error(`The file could not be loaded (${response.status}).`);
    return parsePhrase(await response.json());
  } catch (cause) {
    const detail = cause instanceof Error ? cause.message : String(cause);
    throw new Error(`There is a problem with public/phrase.json. ${detail}`, { cause });
  }
}
