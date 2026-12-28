import { MAX_RECORDING_SECONDS } from '../audio/recorder';

export type Stage = 'idle' | 'asking' | 'recording' | 'analysing';

interface Props {
  stage: Stage;
  again: boolean;
  ready: boolean;
  onStart: () => void;
  onStop: () => void;
}

/** One button for start, stop and retry, so keyboard focus never moves or gets lost. */
export function Recorder({ stage, again, ready, onStart, onStop }: Props) {
  const label = {
    idle: again ? 'Record again' : 'Record',
    asking: 'Allow the microphone…',
    recording: 'Stop',
    analysing: 'Listening to your clip…',
  }[stage];
  const recording = stage === 'recording';
  const usable = ready && (recording || stage === 'idle');

  return (
    <div className="recorder">
      <button
        type="button"
        className={recording ? 'primary recording' : 'primary'}
        aria-disabled={!usable}
        aria-describedby="record-hint"
        onClick={() => usable && (recording ? onStop() : onStart())}
      >
        <span className={recording ? 'icon-stop' : 'icon-record'} aria-hidden="true" />
        {label}
      </button>
      <div className="time-bar" aria-hidden="true">
        {recording && <div style={{ animationDuration: `${MAX_RECORDING_SECONDS}s` }} />}
      </div>
      <p id="record-hint" className="hint">
        Up to {MAX_RECORDING_SECONDS} seconds. Your voice never leaves this device.
      </p>
    </div>
  );
}
