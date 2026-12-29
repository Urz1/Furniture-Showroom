import type { CSSProperties } from 'react';
import { SCROLL_LENGTH_VH, SCROLL_LENGTH_VH_TOUCH } from '@/story/timeline';

/**
 * Sets the total scroll length: the desktop length, or the shorter touch one on touch screens
 * (globals.css, .story-spacer). Server-rendered with its final height, so the browser restores
 * the scroll position on reload before any JS runs.
 */
export function StorySpacer() {
  return (
    <div
      data-story-spacer
      className="story-spacer"
      aria-hidden="true"
      style={
        {
          '--story-length': `${SCROLL_LENGTH_VH}vh`,
          '--story-length-touch': `${SCROLL_LENGTH_VH_TOUCH}vh`,
        } as CSSProperties
      }
    />
  );
}
