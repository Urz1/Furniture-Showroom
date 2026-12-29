/**
 * Tiny navigation facade for the HTML overlay. It does not import GSAP or Lenis, so the overlay can
 * live in the initial bundle; the lazy scroll engine registers the real implementation. Before the
 * engine loads, it falls back to native scrolling.
 */
import { chapterIndexOf } from './chapters';
import { CHAPTERS, type ChapterId } from './timeline';

export interface StoryControls {
  /** Scroll to a chapter start. Neighbouring chapters scroll smoothly; far ones jump behind a veil. */
  goToChapter: (id: ChapterId) => void;
  /** Jump straight to a progress value (used by tests and debug). */
  jumpTo: (progress: number) => void;
  /** Hold the story where it is (inspect mode): scrolling stops, the soft snap waits. */
  pause: () => void;
  /** Let the story scroll again, from exactly where it was paused. */
  resume: () => void;
  /** Glide on to the next rest point of the story (the "Continue" button). */
  next: () => void;
}

/** Scroll position for a progress value: the story spans the spacer only (content follows it). */
function nativeY(progress: number): number {
  const spacer = document.querySelector<HTMLElement>('[data-story-spacer]');
  if (!spacer) return 0;
  return spacer.offsetTop + progress * (spacer.offsetHeight - window.innerHeight);
}

const fallback: StoryControls = {
  goToChapter: (id) => {
    const chapter = CHAPTERS[chapterIndexOf(id)];
    if (chapter) window.scrollTo({ top: nativeY(chapter.start), behavior: 'auto' });
  },
  jumpTo: (progress) => window.scrollTo({ top: nativeY(progress), behavior: 'auto' }),
  pause: () => {},
  resume: () => {},
  next: () => window.scrollBy({ top: window.innerHeight, behavior: 'smooth' }),
};

let impl: StoryControls = fallback;

export const storyControls: StoryControls = {
  goToChapter: (id) => impl.goToChapter(id),
  jumpTo: (p) => impl.jumpTo(p),
  pause: () => impl.pause(),
  resume: () => impl.resume(),
  next: () => impl.next(),
};

export function registerStoryControls(next: StoryControls | null): void {
  impl = next ?? fallback;
}
