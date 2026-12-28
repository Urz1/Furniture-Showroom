'use client';

import { useEffect, useRef, useState } from 'react';
import { cityScreen } from '@/store/cityMarkers';

export interface CityMarker {
  slug: string;
  name: string;
  area: string;
  address: string;
  /** Pre-formatted lines, e.g. "Mon–Sat 09:00–19:00". */
  hours: string[];
  directions: string;
}

interface Text {
  markers: string;
  open: string;
  hours: string;
  directions: string;
  call: string;
  close: string;
}

/** Below this marker opacity the buttons are inert and hidden. */
const ACTIVE_OPACITY = 0.05;
/** The contact section (src/ui/Contact.tsx) and how far up the screen its top must come (as an
 *  IntersectionObserver root margin) before the markers hide. */
const CONTACT_ID = 'contact';
const CONTACT_COVER_MARGIN = '0px 0px -45% 0px';
/** A hover card waits this long (ms) before closing, so the pointer can travel onto it. */
const HOVER_CLOSE_MS = 220;

/** Half the button's height and the dot's offset from its left edge (px, globals.css). */
const BUTTON_HALF = 22;
/** Scratch rectangles for label placement (x0, y0, x1, y1 per placed marker). */
const placed: number[] = [];
/** Scratch: marker indices from east to west. */
const order: number[] = [];

/**
 * Each label sits to the right of its glow, or flips to the left when it would run into a label
 * already placed (or off the right edge). When neither side has room (close showrooms on a short
 * landscape phone), the marker shows its dot only, as maps hide colliding labels: still a 44 px
 * button with its name for screen readers, and the name is on the card it opens. Writes
 * `data-side` only when it changes.
 */
function placeLabels(items: (HTMLDivElement | null)[], widths: number[]): void {
  placed.length = 0;
  // From the east: a label prefers the right, so placing the eastern ones first lets a close
  // western neighbour flip to its left (insertion sort, no allocation).
  order.length = 0;
  for (let i = 0; i < items.length; i++) {
    let k = order.length;
    order.push(i);
    while (k > 0 && cityScreen.x[order[k - 1]!]! < cityScreen.x[i]!) {
      order[k] = order[k - 1]!;
      k--;
    }
    order[k] = i;
  }
  for (let n = 0; n < order.length; n++) {
    const i = order[n]!;
    const item = items[i];
    if (!item || i >= cityScreen.count || cityScreen.onScreen[i] !== 1) continue;
    const x = cityScreen.x[i]!;
    const y = cityScreen.y[i]!;
    const w = widths[i] ?? 0;
    const y0 = y - BUTTON_HALF;
    const y1 = y + BUTTON_HALF;
    const hits = (x0: number, x1: number) => {
      for (let k = 0; k < placed.length; k += 4)
        if (x0 < placed[k + 2]! && placed[k]! < x1 && y0 < placed[k + 3]! && placed[k + 1]! < y1)
          return true;
      return false;
    };
    const rx0 = x - BUTTON_HALF;
    const lx1 = x + BUTTON_HALF;
    const rightFits = !hits(rx0, rx0 + w) && rx0 + w <= window.innerWidth;
    const leftFits = !rightFits && !hits(lx1 - w, lx1) && lx1 - w >= 0;
    const side = rightFits ? 'right' : leftFits ? 'left' : 'dot';
    if (item.dataset.side !== side) item.dataset.side = side;
    if (side === 'right') placed.push(rx0, y0, rx0 + w, y1);
    else if (side === 'left') placed.push(lx1 - w, y0, lx1, y1);
    else placed.push(x - BUTTON_HALF, y0, x + BUTTON_HALF, y1);
  }
}

/**
 * Real buttons over the branch glows on the city map (positions from src/store/cityMarkers.ts,
 * applied as transforms in a rAF loop, so React never re-renders on scroll). Hover or tap opens
 * one shared card with the address, hours, a Google Maps directions link and the phone: beside
 * the marker on wide screens, a sheet at the bottom on phones. The phone is demo text, never a
 * tel: link, while `phoneIsDemo` (CLAUDE.md, Demo mode).
 */
export function CityMarkers({
  markers,
  text,
  phone,
}: {
  markers: CityMarker[];
  text: Text;
  /** null while the phone is unknown (the card leaves it out). */
  phone: { display: string; href: string | null } | null;
}) {
  const root = useRef<HTMLElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const items = useRef<(HTMLDivElement | null)[]>([]);
  const [open, setOpen] = useState<number | null>(null);
  const openRef = useRef<number | null>(null);
  const pinned = useRef(false);
  const closeTimer = useRef(0);

  useEffect(() => {
    openRef.current = open;
    document.documentElement.toggleAttribute('data-city-card', open !== null);
    return () => document.documentElement.removeAttribute('data-city-card');
  }, [open]);

  useEffect(() => {
    let frame = 0;
    let seen = -1;
    /** The card last placed (it is placed again when another opens, even on a still map). */
    let seenOpen: number | null = null;
    let active = false;
    // Button widths (label included), measured when the markers show and on resize only.
    const widths: number[] = [];
    const measure = () => {
      for (let i = 0; i < items.current.length; i++)
        widths[i] = items.current[i]?.firstElementChild?.getBoundingClientRect().width ?? 0;
    };
    window.addEventListener('resize', measure);
    // The contact section scrolls up over the map after the story: the markers step away.
    let covered = false;
    const contact = document.getElementById(CONTACT_ID);
    const observer = contact
      ? new IntersectionObserver(
          ([entry]) => {
            covered = entry?.isIntersecting ?? false;
            seen = -1;
          },
          { rootMargin: CONTACT_COVER_MARGIN },
        )
      : null;
    if (contact) observer?.observe(contact);
    const tick = () => {
      frame = requestAnimationFrame(tick);
      if (cityScreen.version === seen && openRef.current === seenOpen) return;
      seen = cityScreen.version;
      seenOpen = openRef.current;
      const el = root.current;
      if (!el) return;
      const now = cityScreen.opacity > ACTIVE_OPACITY && !covered;
      if (now !== active) {
        active = now;
        el.toggleAttribute('data-visible', now);
        el.inert = !now;
        if (!now) setOpen(null);
        if (now) measure();
      }
      el.style.opacity = String(cityScreen.opacity);
      if (!now) return;
      for (let i = 0; i < items.current.length; i++) {
        const item = items.current[i];
        if (!item) continue;
        const on = i < cityScreen.count && cityScreen.onScreen[i] === 1;
        item.style.visibility = on ? 'visible' : 'hidden';
        if (on)
          item.style.transform = `translate3d(${cityScreen.x[i]!.toFixed(1)}px, ${cityScreen.y[i]!.toFixed(1)}px, 0)`;
      }
      placeLabels(items.current, widths);
      const o = openRef.current;
      if (o !== null && card.current) {
        card.current.style.setProperty('--x', `${cityScreen.x[o]!.toFixed(1)}px`);
        card.current.style.setProperty('--y', `${cityScreen.y[o]!.toFixed(1)}px`);
      }
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);

  useEffect(() => {
    if (open === null) return;
    const close = () => {
      setOpen(null);
      pinned.current = false;
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) close();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onDown);
    };
  }, [open]);

  const hoverOpen = (i: number) => {
    window.clearTimeout(closeTimer.current);
    if (!pinned.current) setOpen(i);
  };
  const hoverClose = () => {
    if (pinned.current) return;
    window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => setOpen(null), HOVER_CLOSE_MS);
  };
  useEffect(() => () => window.clearTimeout(closeTimer.current), []);

  const m = open === null ? null : markers[open];
  return (
    <section ref={root} className="city-markers" data-city-markers aria-label={text.markers} inert>
      {markers.map((marker, i) => (
        <div
          key={marker.slug}
          ref={(el) => {
            items.current[i] = el;
          }}
          className="city-marker"
          data-city-marker={marker.slug}
          data-open={open === i || undefined}
          onPointerEnter={(e) => e.pointerType === 'mouse' && hoverOpen(i)}
          onPointerLeave={(e) => e.pointerType === 'mouse' && hoverClose()}
        >
          <button
            type="button"
            className="city-marker__button"
            aria-expanded={open === i}
            aria-controls="city-card"
            aria-label={text.open.replace('{name}', marker.name)}
            onClick={() => {
              window.clearTimeout(closeTimer.current);
              // A click pins the card open (or closes it if it was already pinned here).
              if (open === i && pinned.current) {
                pinned.current = false;
                setOpen(null);
              } else {
                pinned.current = true;
                setOpen(i);
              }
            }}
          >
            <span className="city-marker__dot" aria-hidden="true" />
            <span className="city-marker__label">{marker.name}</span>
          </button>
        </div>
      ))}
      <div
        ref={card}
        id="city-card"
        className="city-card"
        role="group"
        aria-label={m?.name}
        hidden={!m}
        data-city-card={m?.slug}
        onPointerEnter={(e) => e.pointerType === 'mouse' && open !== null && hoverOpen(open)}
        onPointerLeave={(e) => e.pointerType === 'mouse' && hoverClose()}
      >
        {m && (
          <>
            <h3 className="city-card__name">{m.name}</h3>
            {m.address && <p className="city-card__address">{m.address}</p>}
            {m.hours.length > 0 && (
              <p className="city-card__hours">
                <span className="sr-only">{text.hours}: </span>
                {m.hours.join(' · ')}
              </p>
            )}
            <div className="city-card__actions">
              <a href={m.directions} target="_blank" rel="noopener noreferrer">
                {text.directions}
              </a>
              {phone &&
                (phone.href ? (
                  <a href={phone.href}>{text.call}</a>
                ) : (
                  <span className="city-card__phone">
                    {text.call} {phone.display}
                  </span>
                ))}
            </div>
            <button
              type="button"
              className="city-card__close"
              onClick={() => {
                pinned.current = false;
                setOpen(null);
              }}
            >
              {text.close}
            </button>
          </>
        )}
      </div>
    </section>
  );
}
