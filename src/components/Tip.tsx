import type { Message } from '../text';

export interface Feedback extends Message {
  tone: 'tip' | 'good' | 'problem';
}

const HEADING = { tip: 'Tip', good: 'Well done', problem: 'Try again' };

/**
 * The live region stays on the page and only its content changes, which is what
 * makes screen readers announce it. It is emptied while recording, so that a
 * repeated tip is announced again and speech output does not leak into the clip.
 */
export function Tip({ feedback }: { feedback: Feedback | null }) {
  return (
    <div role="status" aria-atomic="true">
      {feedback && (
        <div className={`tip ${feedback.tone}`}>
          <p className="tip-kind">{HEADING[feedback.tone]}</p>
          <p className="tip-title">{feedback.title}</p>
          <p>{feedback.body}</p>
        </div>
      )}
    </div>
  );
}
