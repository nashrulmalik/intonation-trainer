import type { Clip } from './types';

/** Windowed-sinc low-pass filter with no delay, so that pitch stays aligned in time. */
export function lowPass({ samples, sampleRate }: Clip, cutoffHz: number): Clip {
  const half = Math.round((1.65 * sampleRate) / cutoffHz);
  const cutoff = cutoffHz / sampleRate;
  const kernel = Float64Array.from({ length: 2 * half + 1 }, (_, i) => {
    const n = i - half;
    const sinc = n === 0 ? 2 * cutoff : Math.sin(2 * Math.PI * cutoff * n) / (Math.PI * n);
    return sinc * (0.54 + 0.46 * Math.cos((Math.PI * n) / half));
  });
  const gain = kernel.reduce((a, b) => a + b, 0);

  const out = new Float32Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    let sum = 0;
    const from = Math.max(-half, -i);
    const to = Math.min(half, samples.length - 1 - i);
    for (let n = from; n <= to; n++) sum += samples[i + n] * kernel[n + half];
    out[i] = sum / gain;
  }
  return { samples: out, sampleRate };
}
