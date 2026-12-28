import { frameTime } from '../analysis/frames';
import { voicedRuns } from '../analysis/pitch';
import { voicedValues } from '../analysis/semitones';
import { syllableLevels } from '../analysis/syllables';
import type { Contour, Phrase } from '../analysis/types';

const WIDTH = 360;
const HEIGHT = 230;
const PLOT = { left: 8, right: 352, top: 22, bottom: 188 };
/** Learner markers, every this many frames. They separate the curves without color. */
const MARKER_EVERY = 6;
/** Never zoom in further than this, so that a flat voice looks flat. */
const MIN_SPAN_SEMITONES = 8;

interface Props {
  phrase: Phrase;
  reference: Contour;
  learner: Contour | null;
}

export function PitchChart({ phrase, reference, learner }: Props) {
  const { syllables, stressedSyllable } = phrase;
  const startTime = syllables[0].start;
  const endTime = syllables[syllables.length - 1].end;
  const x = (seconds: number) =>
    PLOT.left + ((seconds - startTime) / (endTime - startTime)) * (PLOT.right - PLOT.left);

  const values = [...voicedValues(reference), ...voicedValues(learner ?? [])];
  const low = Math.min(...values);
  const high = Math.max(...values);
  const span = Math.max(high - low, MIN_SPAN_SEMITONES) * 1.1;
  const top = (high + low + span) / 2;
  const y = (semitones: number) =>
    PLOT.top + ((top - semitones) / span) * (PLOT.bottom - PLOT.top);

  const point = (contour: Contour, i: number) =>
    `${x(frameTime(i)).toFixed(1)} ${y(contour[i]!).toFixed(1)}`;
  const toPath = (contour: Contour) =>
    voicedRuns(contour)
      .map(([from, to]) => {
        const points = Array.from({ length: to - from }, (_, k) => point(contour, from + k));
        // A lone frame still needs a line segment to show up as a dot.
        return `M${points.join('L')}${points.length === 1 ? `L${points[0]}` : ''}`;
      })
      .join('');

  const stressed = syllables[stressedSyllable];

  return (
    <figure className="chart">
      <ul className="legend" aria-hidden="true">
        <li>
          <svg width="34" height="12"><line className="ref-line" x1="3" x2="31" y1="6" y2="6" /></svg>
          Reference (solid)
        </li>
        <li>
          <svg width="34" height="12">
            <line className="you-line" x1="3" x2="31" y1="6" y2="6" />
            <circle className="you-dot" cx="17" cy="6" r="4" />
          </svg>
          You (dashed, circles)
        </li>
      </ul>

      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label={`Pitch of “${phrase.text}” over time${learner ? ', reference and you' : ', reference only'}. The same information is in the table below.`}
      >
        <clipPath id="plot-area">
          <rect x="0" y="0" width={WIDTH} height={PLOT.bottom + 4} />
        </clipPath>
        <rect
          className="stress-band"
          x={x(stressed.start)}
          width={x(stressed.end) - x(stressed.start)}
          y={PLOT.top}
          height={HEIGHT - PLOT.top - 2}
          rx="4"
        />
        {syllables.map((s, i) => (
          <g key={i}>
            {i > 0 && (
              <line className="grid" x1={x(s.start)} x2={x(s.start)} y1={PLOT.top} y2={PLOT.bottom} />
            )}
            <text
              className={i === stressedSyllable ? 'syllable stressed' : 'syllable'}
              x={(x(s.start) + x(s.end)) / 2}
              y={PLOT.bottom + 20}
            >
              {s.label}
            </text>
          </g>
        ))}
        <text className="stress-note" x={(x(stressed.start) + x(stressed.end)) / 2} y={PLOT.bottom + 34}>
          main stress
        </text>
        <line className="axis" x1={PLOT.left} x2={PLOT.right} y1={PLOT.bottom} y2={PLOT.bottom} />
        <text className="axis-label" x={PLOT.left} y={14}>↑ higher pitch</text>

        <g clipPath="url(#plot-area)">
          <path className="ref-line" d={toPath(reference)} />
          {learner && (
            <>
              <path className="you-line" d={toPath(learner)} />
              {learner.map((v, i) =>
                v !== null && i % MARKER_EVERY === 0 ? (
                  <circle key={i} className="you-dot" cx={x(frameTime(i))} cy={y(v)} r="3.5" />
                ) : null,
              )}
            </>
          )}
        </g>
      </svg>

      <LevelTable phrase={phrase} reference={reference} learner={learner} />
    </figure>
  );
}

const describe = (level: number | null): string => {
  if (level === null) return 'no pitch';
  const rounded = Math.round(level);
  return rounded === 0 ? 'middle' : `${Math.abs(rounded)} ${rounded > 0 ? 'above' : 'below'}`;
};

function LevelTable({ phrase, reference, learner }: Props) {
  const referenceLevels = syllableLevels(reference, phrase);
  const learnerLevels = learner && syllableLevels(learner, phrase);
  return (
    <details>
      <summary>Show as a table</summary>
      <table>
        <caption>Semitones above or below each speaker’s own middle pitch</caption>
        <thead>
          <tr>
            <th scope="col">Syllable</th>
            <th scope="col">Reference</th>
            {learnerLevels && <th scope="col">You</th>}
          </tr>
        </thead>
        <tbody>
          {phrase.syllables.map((s, i) => (
            <tr key={i}>
              <th scope="row">{s.label}{i === phrase.stressedSyllable && ' (main stress)'}</th>
              <td>{describe(referenceLevels[i])}</td>
              {learnerLevels && <td>{describe(learnerLevels[i])}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}
