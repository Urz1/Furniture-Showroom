'use client';

import { Children, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { LANDING } from './config';

export interface ReelSlide {
  /** Chapter id the caption links to, its number and name. */
  href: string;
  number: string;
  label: string;
}

/**
 * The hero's turning photos: the server renders every slide (`children`, one element each, in
 * `slides` order); this only says which one shows (data-on on its wrapper, CSS does the fade
 * and the slow push-in) and draws the caption with one button per slide. It turns every
 * LANDING.reelSeconds while on screen and the tab is visible, never under reduced motion, and
 * waits a full turn after the visitor picks a slide.
 */
export function Reel({
  slides,
  label,
  children,
}: {
  slides: ReelSlide[];
  label: string;
  children: ReactNode;
}) {
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  // Bumped when the visitor picks a slide: restarts the timer.
  const [picked, setPicked] = useState(0);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let visible = true;
    const io = new IntersectionObserver(([e]) => (visible = !!e?.isIntersecting));
    if (root.current) io.observe(root.current);
    const timer = window.setInterval(() => {
      if (visible && !document.hidden) setActive((a) => (a + 1) % slides.length);
    }, LANDING.reelSeconds * 1000);
    return () => {
      window.clearInterval(timer);
      io.disconnect();
    };
  }, [slides.length, picked]);

  const now = slides[active]!;
  return (
    <div
      ref={root}
      className="reel"
      role="group"
      aria-roledescription="carousel"
      aria-label={label}
      style={{ '--reel-s': `${LANDING.reelSeconds}s` } as CSSProperties}
    >
      <div className="reel__slides">
        {Children.toArray(children).map((c, i) => (
          <div
            key={i}
            className="reel__slide"
            data-on={i === active || undefined}
            aria-hidden={i !== active || undefined}
          >
            {c}
          </div>
        ))}
      </div>
      <div className="reel__caption">
        <a className="reel__now" href={now.href} aria-live="polite">
          <span className="reel__number">{now.number}</span>
          <span className="reel__label">{now.label}</span>
        </a>
        <ol className="reel__dots">
          {slides.map((s, i) => (
            <li key={s.href}>
              <button
                type="button"
                aria-label={`${s.number} ${s.label}`}
                aria-current={i === active || undefined}
                onClick={() => {
                  setActive(i);
                  setPicked((p) => p + 1);
                }}
              />
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
