import { SCROLL_LENGTH_VH } from '@/story/timeline';

/**
 * Sets the total scroll length. Server-rendered with its final height, so the browser restores the
 * scroll position on reload before any JS runs.
 */
export function StorySpacer() {
  return <div data-story-spacer aria-hidden="true" style={{ height: `${SCROLL_LENGTH_VH}vh` }} />;
}
