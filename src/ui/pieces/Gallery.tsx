'use client';

import { Children, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';

/**
 * A swipeable photo gallery: native horizontal scroll with snap points (touch swipes, trackpads
 * and the arrow keys all work), dots and previous / next buttons when there is more than one
 * photo. The photos themselves are server-rendered children.
 */
export function Gallery({
  children,
  label,
  prev,
  next,
  photoOf,
}: {
  children: ReactNode;
  /** Accessible name of the gallery (the piece's name). */
  label: string;
  prev: string;
  next: string;
  /** "Photo {n} of {total}". */
  photoOf: string;
}) {
  const slides = Children.toArray(children);
  const total = slides.length;
  const [index, setIndex] = useState(0);
  const track = useRef<HTMLDivElement>(null);
  const say = (n: number) =>
    photoOf.replace('{n}', String(n + 1)).replace('{total}', String(total));

  const go = (n: number) => {
    const el = track.current;
    if (!el) return;
    const to = Math.max(0, Math.min(total - 1, n));
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollTo({ left: to * el.clientWidth, behavior: reduce ? 'auto' : 'smooth' });
  };
  const onScroll = () => {
    const el = track.current;
    if (el) setIndex(Math.round(el.scrollLeft / Math.max(1, el.clientWidth)));
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight') go(index + 1);
    else if (e.key === 'ArrowLeft') go(index - 1);
    else return;
    e.preventDefault();
  };

  return (
    <div className="gallery" role="region" aria-roledescription="carousel" aria-label={label}>
      <div
        ref={track}
        className="gallery__track"
        onScroll={onScroll}
        onKeyDown={total > 1 ? onKey : undefined}
        tabIndex={total > 1 ? 0 : undefined}
      >
        {slides.map((s, i) => (
          <div
            key={i}
            className="gallery__slide"
            role="group"
            aria-roledescription="slide"
            aria-label={say(i)}
          >
            {s}
          </div>
        ))}
      </div>
      {total > 1 && (
        <div className="gallery__controls">
          <button type="button" onClick={() => go(index - 1)} disabled={index === 0}>
            <span aria-hidden="true">←</span>
            <span className="sr-only">{prev}</span>
          </button>
          <ol className="gallery__dots" aria-hidden="true">
            {slides.map((_, i) => (
              <li key={i} data-current={i === index || undefined} />
            ))}
          </ol>
          <button type="button" onClick={() => go(index + 1)} disabled={index === total - 1}>
            <span aria-hidden="true">→</span>
            <span className="sr-only">{next}</span>
          </button>
          <p className="sr-only" aria-live="polite">
            {say(index)}
          </p>
        </div>
      )}
    </div>
  );
}
