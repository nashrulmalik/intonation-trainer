import type { Clip } from '../analysis/types';

/** Enough for pitch and vowel sounds, and small enough to analyse quickly on a phone. */
const ANALYSIS_RATE = 16000;

/** Decodes any audio the browser can play to mono at one shared sample rate. */
export async function decodeClip(data: ArrayBuffer): Promise<Clip> {
  // decodeAudioData resamples to the context's own rate.
  const context = new OfflineAudioContext(1, 1, ANALYSIS_RATE);
  const audio = await context.decodeAudioData(data);
  const samples = new Float32Array(audio.length);
  for (let c = 0; c < audio.numberOfChannels; c++) {
    audio.getChannelData(c).forEach((v, i) => (samples[i] += v / audio.numberOfChannels));
  }
  return { samples, sampleRate: audio.sampleRate };
}

export class ReferenceMissingError extends Error {}

export async function loadReferenceClip(url: string): Promise<Clip> {
  const response = await fetch(url, { cache: 'no-cache' });
  // Some servers, Vite's included, can answer a missing file with the app's own HTML page.
  const isPage = response.headers.get('content-type')?.includes('text/html');
  if (response.status === 404 || isPage) throw new ReferenceMissingError();
  if (!response.ok) throw new Error(`The server answered with status ${response.status}.`);
  return decodeClip(await response.arrayBuffer());
}
