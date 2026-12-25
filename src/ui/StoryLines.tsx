import { copy } from '@/content/copy';
import { storyLineOpacity } from '@/story/chapters';
import { STORY_LINES, type StoryLineId } from '@/story/timeline';

/**
 * Every story line is real HTML (SEO, screen readers, no-WebGL). The scroll engine fades each one
 * in and out over its range in timeline.ts; the server renders the progress-0 state.
 */
export function StoryLines() {
  return (
    <section className="story-lines" aria-label="Story">
      {copy.storyLines.map((line) => {
        const range = STORY_LINES[line.beat as StoryLineId];
        const opacity = range ? storyLineOpacity(0, range) : 0;
        return (
          <p
            key={line.beat}
            className="story-line"
            data-story-line={line.beat}
            style={{ opacity, visibility: opacity > 0 ? 'visible' : 'hidden' }}
          >
            {line.text}
          </p>
        );
      })}
    </section>
  );
}
