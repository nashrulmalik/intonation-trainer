import { PitchDetector } from 'pitchy';
import { frameCount, readFrame, rms } from './frames';
import { lowPass } from './lowPass';
import { fixOctaveJumps } from './octave';
import { median, toSemitones } from './semitones';
import type { Clip, Contour } from './types';

export const PITCH = {
  minHz: 70,
  maxHz: 500,
  /** Short, so that pitch barely moves within one window even in a quick accent. */
  windowSeconds: 0.03,
  /**
   * High harmonics blur first when pitch moves quickly, which lowers clarity on exactly
   * the rises and falls we care about. Removing them keeps those frames.
   */
  lowPassHz: 600,
  /** pitchy's 0..1 confidence. Frames below this are treated as unvoiced. */
  minClarity: 0.75,
  /** Frames quieter than this share of the clip's loudest frame are ignored. */
  minRelativeLevel: 0.05,
  /** Absolute floor, so that a silent clip's background noise is never analysed. */
  minLevel: 0.002,
  /** Voiced runs shorter than this many frames are almost always noise. */
  minRunFrames: 3,
  smoothingFrames: 5,
} as const;

/** Raw pitch per frame in Hz, with unclear, quiet and out-of-range frames dropped. */
export function detectPitch(input: Clip): Contour {
  const clip = lowPass(input, PITCH.lowPassHz);
  const window = new Float32Array(Math.round(clip.sampleRate * PITCH.windowSeconds));
  const detector = PitchDetector.forFloat32Array(window.length);
  const frames = Array.from({ length: frameCount(clip) }, (_, i) => {
    readFrame(clip, i, window);
    const level = rms(window);
    if (level < PITCH.minLevel) return { level, hz: 0, clarity: 0 };
    const [hz, clarity] = detector.findPitch(window, clip.sampleRate);
    return { level, hz, clarity };
  });
  const loudest = frames.reduce((max, f) => Math.max(max, f.level), 0);

  return frames.map(({ level, hz, clarity }) =>
    clarity >= PITCH.minClarity &&
    level >= loudest * PITCH.minRelativeLevel &&
    hz >= PITCH.minHz &&
    hz <= PITCH.maxHz
      ? hz
      : null,
  );
}

/** Start (inclusive) and end (exclusive) of each unbroken voiced stretch. */
export function voicedRuns(contour: Contour): [number, number][] {
  const runs: [number, number][] = [];
  let start = -1;
  for (let i = 0; i <= contour.length; i++) {
    const voiced = i < contour.length && contour[i] !== null;
    if (voiced && start < 0) start = i;
    if (!voiced && start >= 0) {
      runs.push([start, i]);
      start = -1;
    }
  }
  return runs;
}

export function dropShortRuns(contour: Contour, minFrames: number): Contour {
  const kept: Contour = contour.map(() => null);
  for (const [start, end] of voicedRuns(contour)) {
    if (end - start >= minFrames) for (let i = start; i < end; i++) kept[i] = contour[i];
  }
  return kept;
}

/** Running median inside each voiced run, so smoothing never bridges a gap. */
export function smooth(contour: Contour, width: number): Contour {
  const out = [...contour];
  for (const [start, end] of voicedRuns(contour)) {
    for (let i = start; i < end; i++) {
      // Shrink the window symmetrically at the edges to keep rises and falls intact.
      const half = Math.min(width >> 1, i - start, end - 1 - i);
      out[i] = median(contour.slice(i - half, i + half + 1) as number[]);
    }
  }
  return out;
}

/** The one pitch pipeline, used for both the reference and the learner. */
export function extractPitch(clip: Clip): Contour {
  const clear = dropShortRuns(detectPitch(clip), PITCH.minRunFrames);
  const steady = fixOctaveJumps(clear, PITCH.minHz, PITCH.maxHz);
  return toSemitones(smooth(steady, PITCH.smoothingFrames));
}
