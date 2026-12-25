'use client';

import { storyControls } from '@/story/controls';
import { CHAPTERS } from '@/story/timeline';

/**
 * Thin progress line with chapter names. The fill (data-progress-fill) and the active label
 * (data-active) are written by the scroll engine's ticker, never by React.
 */
export function ProgressLine({ label }: { label: string }) {
  return (
    <nav className="progress" aria-label={label}>
      <div className="progress__track">
        <span className="progress__fill" data-progress-fill />
      </div>
      <ol className="progress__labels">
        {CHAPTERS.map((c, i) => (
          <li key={c.id} style={{ left: `${c.start * 100}%` }}>
            <button
              type="button"
              data-chapter-label={c.id}
              data-active={i === 0 ? '' : undefined}
              onClick={() => storyControls.goToChapter(c.id)}
            >
              {c.label}
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}
