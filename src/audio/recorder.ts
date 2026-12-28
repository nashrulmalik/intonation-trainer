export const MAX_RECORDING_SECONDS = 5;

/** All off: this processing is made for calls and can distort pitch and loudness. */
const REQUESTED = {
  echoCancellation: false,
  noiseSuppression: false,
  autoGainControl: false,
} as const;

export type MicSetting = keyof typeof REQUESTED;
/** What the browser really applied. Undefined means that it did not say. */
export type AppliedSettings = Record<MicSetting, boolean | undefined>;

export type MicProblem = 'denied' | 'notFound' | 'busy' | 'unsupported' | 'failed';

export class MicError extends Error {
  constructor(readonly problem: MicProblem) {
    super(`Microphone: ${problem}`);
  }
}

export interface Recording {
  settings: AppliedSettings;
  /** Resolves when recording ends, by stop() or at the time limit. Held in memory only. */
  result: Promise<Blob>;
  stop: () => void;
}

const problemFor = (error: unknown): MicProblem => {
  switch (error instanceof DOMException ? error.name : '') {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'denied';
    case 'NotFoundError':
      return 'notFound';
    case 'NotSupportedError':
      return 'unsupported';
    case 'NotReadableError':
    case 'AbortError':
      return 'busy';
    default:
      return 'failed';
  }
};

export function readSettings(settings: MediaTrackSettings): AppliedSettings {
  // echoCancellation may be reported as a mode name, which means that it is on.
  const isOn = (value: unknown) => (value === undefined ? undefined : value !== false);
  return {
    echoCancellation: isOn(settings.echoCancellation),
    noiseSuppression: isOn(settings.noiseSuppression),
    autoGainControl: isOn(settings.autoGainControl),
  };
}

export async function startRecording(): Promise<Recording> {
  // mediaDevices does not exist on pages served without HTTPS (localhost is fine).
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
    throw new MicError('unsupported');
  }

  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { ...REQUESTED, channelCount: 1 } });
  } catch (error) {
    throw new MicError(problemFor(error));
  }
  const releaseMic = () => stream.getTracks().forEach((track) => track.stop());

  try {
    const recorder = new MediaRecorder(stream, { audioBitsPerSecond: 128_000 });
    const chunks: Blob[] = [];
    const stop = () => {
      if (recorder.state !== 'inactive') recorder.stop();
    };
    const result = new Promise<Blob>((resolve, reject) => {
      recorder.ondataavailable = ({ data }) => chunks.push(data);
      recorder.onerror = () => {
        releaseMic();
        reject(new MicError('failed'));
      };
      recorder.onstop = () => {
        clearTimeout(timer);
        releaseMic();
        resolve(new Blob(chunks, { type: recorder.mimeType }));
      };
    });
    recorder.start();
    const timer = setTimeout(stop, MAX_RECORDING_SECONDS * 1000);
    return { settings: readSettings(stream.getAudioTracks()[0].getSettings()), result, stop };
  } catch {
    releaseMic();
    throw new MicError('failed');
  }
}
