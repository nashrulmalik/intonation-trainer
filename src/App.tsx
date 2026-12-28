import { useEffect, useRef, useState } from 'react';
import { analyzeAttempt, analyzeReference } from './analysis/analyze';
import type { Reference } from './analysis/analyze';
import type { Contour, Phrase } from './analysis/types';
import { decodeClip, loadReferenceClip, ReferenceMissingError } from './audio/loadClip';
import { MicError, startRecording } from './audio/recorder';
import type { AppliedSettings, Recording } from './audio/recorder';
import { MicSettings } from './components/MicSettings';
import { PitchChart } from './components/PitchChart';
import { Recorder } from './components/Recorder';
import type { Stage } from './components/Recorder';
import { Tip } from './components/Tip';
import type { Feedback } from './components/Tip';
import { loadPhrase } from './phrase/loadPhrase';
import { micMessage, mismatchMessage, recordingMessage, tipMessage } from './text';

const REFERENCE_URL = `${import.meta.env.BASE_URL}audio/reference.wav`;
const PHRASE_URL = `${import.meta.env.BASE_URL}phrase.json`;

interface Setup {
  phrase: Phrase | null;
  reference: Reference | null;
  problem: string | null;
}

async function loadSetup(): Promise<Setup> {
  let phrase: Phrase | null = null;
  try {
    phrase = await loadPhrase(PHRASE_URL);
    const reference = analyzeReference(await loadReferenceClip(REFERENCE_URL), phrase);
    return {
      phrase,
      reference,
      problem: reference ? null : 'No speech was found in public/audio/reference.wav.',
    };
  } catch (error) {
    if (!phrase) return { phrase, reference: null, problem: (error as Error).message };
    const problem =
      error instanceof ReferenceMissingError
        ? 'The reference clip is missing. Add it at public/audio/reference.wav, then reload this page.'
        : 'The reference clip could not be read. Check that public/audio/reference.wav is a working WAV file, then reload this page.';
    return { phrase, reference: null, problem };
  }
}

export function App() {
  const [setup, setSetup] = useState<Setup | null>(null);
  const [stage, setStage] = useState<Stage>('idle');
  const [settings, setSettings] = useState<AppliedSettings | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [curve, setCurve] = useState<Contour | null>(null);
  const [ownClip, setOwnClip] = useState<string | null>(null);
  const [playProblem, setPlayProblem] = useState(false);
  const recording = useRef<Recording | null>(null);
  const player = useRef<HTMLAudioElement | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    let current = true;
    void loadSetup().then((result) => current && setSetup(result));
    return () => {
      current = false;
    };
  }, []);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      recording.current?.stop();
      player.current?.pause();
    };
  }, []);

  useEffect(() => () => {
    if (ownClip) URL.revokeObjectURL(ownClip);
  }, [ownClip]);

  const play = (url: string) => {
    player.current?.pause();
    setPlayProblem(false);
    const audio = new Audio(url);
    player.current = audio;
    audio.play().catch((error: unknown) => {
      // Pausing to play something else also rejects; that is not a problem.
      if (!(error instanceof DOMException && error.name === 'AbortError')) setPlayProblem(true);
    });
  };

  const record = async (phrase: Phrase, reference: Reference) => {
    player.current?.pause();
    setFeedback(null);
    setStage('asking');
    try {
      const started = await startRecording();
      recording.current = started;
      if (!mounted.current) return started.stop();
      setSettings(started.settings);
      setStage('recording');

      const blob = await started.result;
      if (!mounted.current) return;
      setStage('analysing');
      setCurve(null);
      setOwnClip(URL.createObjectURL(blob));
      // An instant tap on Stop can produce an empty file, which cannot be decoded.
      const clip = blob.size > 0 ? await decodeClip(await blob.arrayBuffer()) : null;
      const attempt = clip
        ? analyzeAttempt(reference, clip, phrase)
        : ({ ok: false, problem: 'tooShort' } as const);

      if (attempt.ok) {
        setCurve(attempt.curve);
        setFeedback({
          tone: attempt.tip.kind === 'good' ? 'good' : 'tip',
          ...tipMessage(attempt.tip, phrase),
        });
      } else {
        setFeedback({ tone: 'problem', ...recordingMessage[attempt.problem] });
      }
    } catch (error) {
      const problem = error instanceof MicError ? error.problem : 'failed';
      setFeedback({ tone: 'problem', ...micMessage[problem] });
    } finally {
      recording.current = null;
      setStage('idle');
    }
  };

  const phrase = setup?.phrase ?? null;
  const reference = setup?.reference ?? null;
  const busy = stage !== 'idle';

  return (
    <main>
      <header>
        <h1>Intonation trainer</h1>
        <p>Listen, say it, and compare the melody of your voice.</p>
      </header>

      {!setup && <p>Loading…</p>}
      {phrase && <p className="phrase" lang="en-US">{phrase.text}</p>}
      {setup?.problem && <p role="alert" className="notice">{setup.problem}</p>}
      {phrase && reference?.mismatch && (
        <p className="notice"><strong>Setup note:</strong> {mismatchMessage(reference.mismatch, phrase)}</p>
      )}

      {phrase && (
        <div className="actions">
          <button
            type="button"
            aria-disabled={!reference || busy}
            onClick={() => reference && !busy && play(REFERENCE_URL)}
          >
            <span className="icon-play" aria-hidden="true" />
            Listen
          </button>
          <Recorder
            stage={stage}
            again={feedback !== null}
            ready={reference !== null}
            onStart={() => reference && void record(phrase, reference)}
            onStop={() => recording.current?.stop()}
          />
        </div>
      )}
      {playProblem && <p role="alert" className="notice">The clip could not be played.</p>}

      <Tip feedback={feedback} />

      {phrase && reference && (
        <section aria-labelledby="chart-title">
          <h2 id="chart-title">Your melody</h2>
          <PitchChart phrase={phrase} reference={reference.pitch} learner={curve} />
          {ownClip && (
            <button type="button" aria-disabled={busy} onClick={() => !busy && play(ownClip)}>
              <span className="icon-play" aria-hidden="true" />
              Play my recording
            </button>
          )}
        </section>
      )}
      {settings && <MicSettings settings={settings} />}
    </main>
  );
}
