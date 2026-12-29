'use client';

import { storyControls } from '@/story/controls';

/**
 * Touch screens only (globals.css): one tap glides the story on to its next rest point
 * (CONTINUE in src/story/timeline.ts), so following the story never needs a swipe per beat.
 * Swiping still works and always wins. Hidden while a piece is inspected and after the last stop.
 */
export function ContinueButton({ label, amharic }: { label: string; amharic: string }) {
  return (
    <button type="button" className="continue" data-continue onClick={() => storyControls.next()}>
      <span className="continue__label">
        {label}
        <span className="continue__am" lang="am">
          {amharic}
        </span>
      </span>
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
        <path
          d="M6 9.5 12 15.5 18 9.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}
