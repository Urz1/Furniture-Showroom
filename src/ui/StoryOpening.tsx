import Link from 'next/link';
import { copy } from '@/content/copy';
import { COLLECTIONS_HREF } from './pieces/data';
import { Tibeb } from './Tibeb';

/**
 * The first thing on screen, over the poster still: "እንኳን ደህና መጡ" (welcome) on a tibeb thread,
 * how to begin (scroll; on touch screens, swipe), and the other way in: the collections. Server-rendered visible, so
 * it is there before any script runs; the scroll engine fades it out over OPENING
 * (src/story/timeline.ts) as the walk begins.
 */
export function StoryOpening() {
  return (
    <div className="story-opening" data-story-opening>
      <Tibeb className="story-opening__tibeb" />
      <p className="story-opening__welcome" lang="am">
        {copy.amharic.welcome}
      </p>
      <p className="story-opening__hint">
        <span className="story-opening__desktop">{copy.opening.hint}</span>
        <span className="story-opening__touch">{copy.opening.hintTouch}</span>
      </p>
      <Link className="story-opening__browse" href={COLLECTIONS_HREF} prefetch={false}>
        {copy.opening.browse}
        <span aria-hidden="true">→</span>
      </Link>
    </div>
  );
}
