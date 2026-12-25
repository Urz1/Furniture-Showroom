'use client';

import { storyControls } from '@/story/controls';
import { SKIP_TARGET_CHAPTER } from '@/story/timeline';

/** Always available until the showroom; jumps there behind a short veil. */
export function SkipStory({ label }: { label: string }) {
  return (
    <button
      type="button"
      className="skip"
      onClick={() => storyControls.goToChapter(SKIP_TARGET_CHAPTER)}
    >
      {label}
    </button>
  );
}
