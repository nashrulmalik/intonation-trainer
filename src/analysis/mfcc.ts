import FFT from 'fft.js';
import { frameCount, readFrame } from './frames';
import type { Clip } from './types';

const WINDOW_SECONDS = 0.025;
const MEL_BANDS = 26;
const COEFFICIENTS = 12;
const MIN_HZ = 100;
const MAX_HZ = 6000;
/** Keeps near-silent frames from producing extreme log values. */
const LOG_FLOOR = 1e-6;

const toMel = (hz: number) => 2595 * Math.log10(1 + hz / 700);
const fromMel = (mel: number) => 700 * (10 ** (mel / 2595) - 1);

/** Triangular filters spaced the way hearing is: fine at low pitch, coarse at high. */
function melFilters(fftSize: number, sampleRate: number): Float64Array[] {
  const top = Math.min(MAX_HZ, sampleRate / 2);
  const edges = Array.from({ length: MEL_BANDS + 2 }, (_, i) => {
    const mel = toMel(MIN_HZ) + ((toMel(top) - toMel(MIN_HZ)) * i) / (MEL_BANDS + 1);
    return (fromMel(mel) * fftSize) / sampleRate;
  });
  return Array.from({ length: MEL_BANDS }, (_, b) => {
    const [low, mid, high] = edges.slice(b, b + 3);
    return Float64Array.from({ length: fftSize / 2 + 1 }, (_, bin) =>
      Math.max(0, Math.min((bin - low) / (mid - low), (high - bin) / (high - mid))),
    );
  });
}

/**
 * Describes the speech sound in each frame: overall loudness, then MFCCs 1-12
 * (the shape of the spectrum, which depends on the vowel or consonant).
 * Pitch is deliberately not a feature. See align.ts.
 */
export function soundFeatures(clip: Clip): number[][] {
  const { sampleRate } = clip;
  const window = new Float32Array(Math.round(sampleRate * WINDOW_SECONDS));
  const fftSize = 2 ** Math.ceil(Math.log2(window.length));
  const fft = new FFT(fftSize);
  const spectrum = fft.createComplexArray() as number[];
  const input = new Array<number>(fftSize).fill(0);
  const filters = melFilters(fftSize, sampleRate);

  return Array.from({ length: frameCount(clip) }, (_, frame) => {
    readFrame(clip, frame, window);
    for (let i = 0; i < window.length; i++) {
      const hann = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (window.length - 1));
      input[i] = window[i] * hann;
    }
    fft.realTransform(spectrum, input);

    const bands = filters.map((filter) => {
      let energy = 0;
      for (let bin = 0; bin < filter.length; bin++) {
        if (filter[bin] > 0) {
          energy += filter[bin] * (spectrum[2 * bin] ** 2 + spectrum[2 * bin + 1] ** 2);
        }
      }
      return Math.log(energy + LOG_FLOOR);
    });

    return Array.from({ length: COEFFICIENTS + 1 }, (_, c) =>
      bands.reduce((sum, e, b) => sum + e * Math.cos((Math.PI * c * (b + 0.5)) / MEL_BANDS), 0),
    );
  });
}

/** Rescales each feature to mean 0 and spread 1, removing microphone and voice differences. */
export function normalizeFeatures(features: number[][]): number[][] {
  if (features.length === 0) return [];
  const stats = features[0].map((_, c) => {
    const mean = features.reduce((sum, f) => sum + f[c], 0) / features.length;
    const variance = features.reduce((sum, f) => sum + (f[c] - mean) ** 2, 0) / features.length;
    return { mean, spread: Math.sqrt(variance) || 1 };
  });
  return features.map((f) => f.map((v, c) => (v - stats[c].mean) / stats[c].spread));
}
