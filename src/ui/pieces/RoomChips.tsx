'use client';

import { useEffect, useRef, useState, type MouseEvent } from 'react';

/** Share of the viewport, from the top, where a room counts as "the one you are in". */
const ACTIVE_LINE = 0.4;

/**
 * The sticky collection bar: "All" plus one chip per chapter. Each chip is a plain anchor (it works
 * without JavaScript); with it, the chip of the room under the reading line is marked current and
 * scrolled into view in the strip (sideways on phones). A click scrolls to the room and replaces
 * the URL hash instead of pushing a history entry, so "back" leaves the page instead of stepping
 * through every chapter visited.
 */
function jump(e: MouseEvent<HTMLAnchorElement>, id: string) {
  const target = document.getElementById(id);
  if (!target || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  window.history.replaceState(window.history.state, '', `#${id}`);
}

export function RoomChips({
  label,
  all,
  allId,
  rooms,
}: {
  label: string;
  all: string;
  /** Id of the element "All" jumps to (the top of the rooms). */
  allId: string;
  /** Each chip: the chapter id, its name and (optional) number shown before it. */
  rooms: { id: string; label: string; number?: string }[];
}) {
  /** Current room id; null = above the rooms ("All"), '' = past them (no chip current). */
  const [active, setActive] = useState<string | null>(null);
  const strip = useRef<HTMLUListElement>(null);

  useEffect(() => {
    const sections = rooms
      .map((r) => document.getElementById(r.id))
      .filter((el): el is HTMLElement => !!el);
    const below = `-${ACTIVE_LINE * 100}% 0px -${(1 - ACTIVE_LINE) * 100 - 1}% 0px`;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setActive(e.target.id);
        const line = window.innerHeight * ACTIVE_LINE;
        // Above the first room (the hero): "All". Below the last (the strip, contact): none.
        const first = sections[0];
        const last = sections.at(-1);
        if (first && first.getBoundingClientRect().top > line) setActive(null);
        else if (last && last.getBoundingClientRect().bottom < line) setActive('');
      },
      { rootMargin: below },
    );
    for (const s of sections) io.observe(s);
    return () => io.disconnect();
  }, [rooms]);

  useEffect(() => {
    const ul = strip.current;
    const chip = ul?.querySelector<HTMLElement>('[aria-current="true"]');
    if (!ul || !chip) return;
    // Centre the current chip in the strip without moving the page.
    const left = chip.offsetLeft - (ul.clientWidth - chip.offsetWidth) / 2;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    ul.scrollTo({ left, behavior: reduce ? 'auto' : 'smooth' });
  }, [active]);

  return (
    <nav className="room-chips" aria-label={label}>
      <ul ref={strip}>
        <li>
          <a
            href={`#${allId}`}
            onClick={(e) => jump(e, allId)}
            aria-current={active === null ? 'true' : undefined}
          >
            {all}
          </a>
        </li>
        {rooms.map((r) => (
          <li key={r.id}>
            <a
              href={`#${r.id}`}
              onClick={(e) => jump(e, r.id)}
              aria-current={active === r.id ? 'true' : undefined}
            >
              {r.number && (
                <span className="room-chips__number" aria-hidden="true">
                  {r.number}
                </span>
              )}
              {r.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
