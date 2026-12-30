'use client';

import Link from 'next/link';
import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';

/** A spot as the plate draws it: where it sits in the cropped box on desktop and on phones
 *  (null where that crop cuts the piece off), and what its card says. */
export interface PlateSpot {
  title: string;
  note: string;
  desktop: { x: number; y: number } | null;
  phone: { x: number; y: number } | null;
}

const pct = (v: number) => `${(v * 100).toFixed(2)}%`;

/**
 * The dots on a lead plate: each opens a small card about the piece under it (its name, a line,
 * and "Ask about this", which opens the form about the collection). One card at a time; Escape
 * or a click elsewhere closes it. The dots sit above the plate's own button, which still opens
 * the photo viewer.
 */
export function Spots({
  spots,
  askHref,
  text,
}: {
  spots: PlateSpot[];
  askHref: string;
  text: { label: string; open: string; ask: string; close: string };
}) {
  const [open, setOpen] = useState<number | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    if (open === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(null);
    };
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(null);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onDown);
    };
  }, [open]);

  return (
    <div ref={root} className="spots" role="group" aria-label={text.label}>
      {spots.map((s, i) => {
        const on = open === i;
        const style = {
          '--x': s.desktop ? pct(s.desktop.x) : undefined,
          '--y': s.desktop ? pct(s.desktop.y) : undefined,
          '--mx': s.phone ? pct(s.phone.x) : undefined,
          '--my': s.phone ? pct(s.phone.y) : undefined,
        } as CSSProperties;
        // The card opens towards the middle of the photo.
        const side = (s.desktop ?? s.phone)!.x > 0.5 ? 'left' : 'right';
        const low = (s.desktop ?? s.phone)!.y > 0.55;
        return (
          <div
            key={s.title}
            className="spot"
            style={style}
            data-desktop={s.desktop ? '' : undefined}
            data-phone={s.phone ? '' : undefined}
            data-open={on || undefined}
            data-side={side}
            data-low={low || undefined}
          >
            <button
              type="button"
              className="spot__dot"
              aria-expanded={on}
              aria-controls={`${id}-${i}`}
              aria-label={text.open.replace('{name}', s.title.toLowerCase())}
              onClick={() => setOpen(on ? null : i)}
            />
            <div className="spot__card" id={`${id}-${i}`} hidden={!on}>
              <p className="spot__title">{s.title}</p>
              <p className="spot__note">{s.note}</p>
              <Link className="spot__ask" href={askHref} scroll={false}>
                {text.ask}
              </Link>
              <button type="button" className="spot__close" onClick={() => setOpen(null)}>
                <span aria-hidden="true">×</span>
                <span className="sr-only">{text.close}</span>
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
