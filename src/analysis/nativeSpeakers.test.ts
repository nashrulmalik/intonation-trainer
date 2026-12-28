import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import phraseFile from '../../public/phrase.json';
import { parsePhrase } from '../phrase/loadPhrase';
import { analyzeAttempt, analyzeReference } from './analyze';
import type { Clip } from './types';

/** Reads the 16-bit mono WAV files used here. The app itself decodes with the browser. */
function readWav(path: string): Clip {
  const file = readFileSync(new URL(path, import.meta.url));
  let chunk = 12;
  while (file.toString('latin1', chunk, chunk + 4) !== 'data') chunk += 8 + file.readUInt32LE(chunk + 4);
  const length = file.readUInt32LE(chunk + 4) / 2;
  const samples = Float32Array.from({ length }, (_, i) => file.readInt16LE(chunk + 8 + i * 2) / 32768);
  return { samples, sampleRate: file.readUInt32LE(24) };
}

describe('real recordings of the shipped phrase', () => {
  const phrase = parsePhrase(phraseFile);
  const reference = analyzeReference(readWav('../../public/audio/reference.wav'), phrase)!;

  it('has a reference clip that agrees with phrase.json', () => {
    expect(reference.mismatch).toBeNull();
  });

  // Native speakers said this naturally, so correcting them would be a false alarm.
  it.each(['slt', 'bdl', 'rms'])('does not correct native speaker %s', (speaker) => {
    const attempt = analyzeAttempt(reference, readWav(`./fixtures/${speaker}.wav`), phrase);
    expect(attempt).toMatchObject({ ok: true, tip: { kind: 'good' } });
  });
});
