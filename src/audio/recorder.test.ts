import { afterEach, describe, expect, it, vi } from 'vitest';
import { readSettings, startRecording } from './recorder';

describe('readSettings', () => {
  it('separates off, on and not reported', () => {
    expect(readSettings({ echoCancellation: false, noiseSuppression: true })).toEqual({
      echoCancellation: false,
      noiseSuppression: true,
      autoGainControl: undefined,
    });
  });
});

describe('startRecording failures', () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    ['NotAllowedError', 'denied'],
    ['NotFoundError', 'notFound'],
    ['NotReadableError', 'busy'],
    ['NotSupportedError', 'unsupported'],
    ['OverconstrainedError', 'failed'],
  ])('%s becomes "%s"', async (name, problem) => {
    vi.stubGlobal('MediaRecorder', class {});
    vi.stubGlobal('navigator', {
      mediaDevices: { getUserMedia: () => Promise.reject(new DOMException('', name)) },
    });
    await expect(startRecording()).rejects.toMatchObject({ problem });
  });

  it('reports a page without microphone support', async () => {
    vi.stubGlobal('navigator', {});
    await expect(startRecording()).rejects.toMatchObject({ problem: 'unsupported' });
  });
});
