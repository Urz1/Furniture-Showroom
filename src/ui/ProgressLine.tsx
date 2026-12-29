'use client';

import type { CSSProperties } from 'react';
import { useEffect, useRef } from 'react';
import { storyControls } from '@/story/controls';
import { CHAPTERS, type ChapterId } from '@/story/timeline';

/** The contact section (src/ui/Contact.tsx), and how far up the screen its top must come (an
 *  IntersectionObserver root margin) before the line steps away. */
const CONTACT_ID = 'contact';
const CONTACT_COVER_MARGIN = '0px 0px -30% 0px';

/**
 * Thin progress line with chapter names. The fill (data-progress-fill) and the active label
 * (data-active) are written by the scroll engine's ticker, never by React. The active chapter
 * also shows its Amharic name, small, above the line. Once the contact section is well up the
 * screen the line steps away (it would sit over the form and the showroom list).
 */
export function ProgressLine({
  label,
  amharic,
}: {
  label: string;
  amharic: Record<ChapterId, string>;
}) {
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    const contact = document.getElementById(CONTACT_ID);
    const el = nav.current;
    if (!contact || !el) return;
    const observer = new IntersectionObserver(
      ([entry]) => el.toggleAttribute('data-covered', entry?.isIntersecting ?? false),
      { rootMargin: CONTACT_COVER_MARGIN },
    );
    observer.observe(contact);
    return () => observer.disconnect();
  }, []);
  return (
    <nav ref={nav} className="progress" aria-label={label}>
      <div className="progress__track">
        <span className="progress__fill" data-progress-fill />
      </div>
      <ol className="progress__labels">
        {CHAPTERS.map((c, i) => (
          <li key={c.id} style={{ left: `${c.start * 100}%`, '--at': c.start } as CSSProperties}>
            <button
              type="button"
              data-chapter-label={c.id}
              data-active={i === 0 ? '' : undefined}
              onClick={() => storyControls.goToChapter(c.id)}
            >
              {c.label}
              <span className="progress__am" lang="am">
                {amharic[c.id]}
              </span>
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}
