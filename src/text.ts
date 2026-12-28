import type { RecordingProblem } from './analysis/analyze';
import type { Tip } from './analysis/tip';
import type { Phrase } from './analysis/types';
import { MAX_RECORDING_SECONDS } from './audio/recorder';
import type { MicProblem } from './audio/recorder';

/** Longer messages live here, so that they are easy to edit or translate. */
export interface Message {
  title: string;
  body: string;
}

export function tipMessage(tip: Tip, phrase: Phrase): Message {
  const stressed = phrase.syllables[phrase.stressedSyllable].label;
  const falls = phrase.finalDirection === 'fall';
  switch (tip.kind) {
    case 'peak': {
      const heard = phrase.syllables[tip.heardOn].label;
      return {
        title: `Make “${stressed}” the highest point`,
        body: `Your voice was highest on “${heard}”. Keep “${heard}” lower, then jump up on “${stressed}”.`,
      };
    }
    case 'direction':
      return falls
        ? {
            title: 'Let your voice fall at the end',
            body: `Your ending did not go down enough, so it can sound like a question. After “${stressed}”, slide down to a low note.`,
          }
        : {
            title: 'Let your voice rise at the end',
            body: `Your ending did not go up enough. After “${stressed}”, slide up to a high note.`,
          };
    case 'range':
      return {
        title: 'Move your voice up and down more',
        body: `Your pitch stayed almost level. Go clearly higher on “${stressed}”, then ${falls ? 'come down low' : 'keep rising'}.`,
      };
    case 'good':
      return {
        title: 'Your melody matches the reference',
        body: 'Nothing big to fix. Say it again to make it feel natural.',
      };
  }
}

export const recordingMessage: Record<RecordingProblem, Message> = {
  tooShort: {
    title: 'That was too short',
    body: 'Say the whole phrase, then press Stop.',
  },
  silent: {
    title: 'We could not hear you',
    body: 'Check that your microphone is on and not muted. Move closer and try again.',
  },
  unclear: {
    title: 'We could not find your voice',
    body: 'There may be too much noise. Move to a quieter place and try again.',
  },
};

export const micMessage: Record<MicProblem, Message> = {
  denied: {
    title: 'The microphone is blocked',
    body: 'Allow the microphone for this page in your browser settings, then try again. Your recording stays on this device.',
  },
  notFound: {
    title: 'No microphone found',
    body: 'Connect a microphone, then try again.',
  },
  busy: {
    title: 'The microphone is not available',
    body: 'Another app may be using it. Close that app, then try again.',
  },
  unsupported: {
    title: 'Recording does not work here',
    body: 'Use an up-to-date browser and open this page over HTTPS or on localhost.',
  },
  failed: {
    title: 'The recording did not work',
    body: `Try again. Recordings can be up to ${MAX_RECORDING_SECONDS} seconds.`,
  },
};

export function mismatchMessage(tip: Tip, phrase: Phrase): string {
  const stressed = phrase.syllables[phrase.stressedSyllable].label;
  const found =
    tip.kind === 'peak'
      ? `is highest on “${phrase.syllables[tip.heardOn].label}”, but phrase.json marks “${stressed}”`
      : tip.kind === 'direction'
        ? `does not clearly ${phrase.finalDirection} at the end, but phrase.json says it should`
        : 'is almost flat';
  return `The reference clip ${found}. Tips may be wrong until the clip and phrase.json agree. Check the syllable timings first.`;
}
