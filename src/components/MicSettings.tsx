import type { AppliedSettings, MicSetting } from '../audio/recorder';

const LABELS: Record<MicSetting, string> = {
  echoCancellation: 'Echo cancellation',
  noiseSuppression: 'Noise suppression',
  autoGainControl: 'Automatic volume',
};

export function MicSettings({ settings }: { settings: AppliedSettings }) {
  const entries = Object.entries(settings) as [MicSetting, boolean | undefined][];
  const allOff = entries.every(([, on]) => on === false);
  return (
    <details className="mic-settings">
      <summary>
        Microphone settings: {allOff ? 'all processing is off, as requested' : 'not all as requested'}
      </summary>
      <dl>
        {entries.map(([name, on]) => (
          <div key={name}>
            <dt>{LABELS[name]}</dt>
            <dd>{on === undefined ? 'Not reported by this browser' : on ? 'On (we asked for off)' : 'Off'}</dd>
          </div>
        ))}
      </dl>
      {!allOff && <p>This processing can change how pitch and loudness look in the chart.</p>}
    </details>
  );
}
