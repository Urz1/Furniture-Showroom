'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Copy } from '@/content/schemas';
import { inspectControls, inspectLayout } from '@/store/inspect';
import { Tibeb } from './Tibeb';
import { useAppStore } from '@/store/useAppStore';

/** Swipe distance (px) on the bottom sheet that closes it (matches INSPECT.sheetCloseSwipe,
 *  kept here so the card never pulls the 3D config into the initial bundle). Down from its top,
 *  or up once it has nothing left to scroll: on a phone, swiping up is how the visitor tries to
 *  scroll on, and the sheet used to swallow it (the page felt stuck). */
const SHEET_CLOSE_SWIPE = 60;

/** A piece as the card shows it: every value already formatted on the server (so the content
 *  and its schemas stay out of the browser bundle). null shows nothing: an unknown client fact
 *  is never shown, nor made up. */
export interface InspectPiece {
  slug: string;
  name: string;
  category: string | null;
  wood: string | null;
  size: { cm: string; in: string } | null;
  finish: string | null;
  price: string | null;
  availability: string | null;
  branch: { slug: string; name: string } | null;
  /** Link to the matching room of Maika's real pieces on /collections (the 3D pieces are staging). */
  room: { href: string; label: string } | null;
}

/** One row of facts; a missing value shows nothing at all (never a made-up figure). */
function Fact({ label, value }: { label: string; value: string | null | undefined }) {
  if (!value) return null;
  return (
    <div className="inspect-card__fact">
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

/**
 * The inspect card: the lifted piece's name, wood, size (cm, or inches on request), finish,
 * price and availability, all from products.ts, with "See it in [branch]" and "Ask about this
 * piece". A column on the right on wide screens, a bottom sheet on phones; the Inspector frames
 * the piece in the space it leaves (it measures itself into inspectLayout). Esc, the close button,
 * a tap outside the piece or scrolling close it.
 */
export function InspectCard({
  pieces,
  text: t,
  email,
}: {
  pieces: readonly InspectPiece[];
  text: Copy['inspect'];
  /** The client's email, or null while unknown: "Ask" then goes to the contact form. */
  email: string | null;
}) {
  const slug = useAppStore((s) => s.selectedPiece);
  const product = slug ? pieces.find((p) => p.slug === slug) : undefined;
  const branch = product?.branch;
  const [unit, setUnit] = useState<'cm' | 'in'>('cm');
  const ref = useRef<HTMLElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const swipe = useRef<number | null>(null);

  // Measure into the shared layout (on open, resize and any change of size).
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !product) {
      inspectLayout.card = null;
      inspectLayout.version++;
      return;
    }
    const measure = () => {
      const r = el.getBoundingClientRect();
      inspectLayout.card = {
        x0: r.left,
        y0: r.top,
        x1: r.right,
        y1: r.bottom,
        vw: window.innerWidth,
        vh: window.innerHeight,
      };
      inspectLayout.version++;
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [product]);

  // Focus moves to the card's heading when it opens (screen readers read the piece), and the
  // story overlay steps back while it is open.
  useEffect(() => {
    if (!product) return;
    heading.current?.focus({ preventScroll: true });
    document.documentElement.dataset.inspecting = 'true';
    return () => {
      delete document.documentElement.dataset.inspecting;
    };
  }, [product]);

  if (!product) return null;
  const mail = email
    ? `mailto:${email}?subject=${encodeURIComponent(t.askSubject.replace('{name}', product.name))}`
    : '#contact';

  return (
    <aside
      ref={ref}
      className="inspect-card"
      role="dialog"
      aria-modal="false"
      aria-labelledby="inspect-card-title"
      data-inspect-card
      onTouchStart={(e) => {
        swipe.current = e.touches[0]?.clientY ?? null;
      }}
      onTouchMove={(e) => {
        const y = e.touches[0]?.clientY;
        const el = ref.current;
        if (swipe.current === null || y === undefined || !el) return;
        const dy = y - swipe.current;
        const atTop = el.scrollTop <= 0;
        const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 1;
        if ((atTop && dy > SHEET_CLOSE_SWIPE) || (atBottom && -dy > SHEET_CLOSE_SWIPE)) {
          swipe.current = null;
          inspectControls.close();
        }
      }}
    >
      {/* A tibeb thread along the top edge (decoration; it takes no space). */}
      <Tibeb className="inspect-card__tibeb" />
      <div className="inspect-card__head">
        <p className="inspect-card__category">{product.category}</p>
        <button
          type="button"
          className="inspect-card__close"
          onClick={() => inspectControls.close()}
          aria-label={t.close}
        >
          <span aria-hidden="true">×</span>
        </button>
      </div>
      <h2 id="inspect-card-title" className="inspect-card__name" ref={heading} tabIndex={-1}>
        {product.name}
      </h2>
      <dl className="inspect-card__facts">
        <Fact label={t.wood} value={product.wood} />
        {product.size && (
          <div className="inspect-card__fact">
            <dt>{t.size}</dt>
            <dd>
              {product.size[unit]}
              <span className="inspect-card__units" role="group" aria-label={t.units}>
                {(['cm', 'in'] as const).map((u) => (
                  <button
                    key={u}
                    type="button"
                    aria-pressed={unit === u}
                    onClick={() => setUnit(u)}
                  >
                    {u}
                  </button>
                ))}
              </span>
            </dd>
          </div>
        )}
        <Fact label={t.finish} value={product.finish} />
        <Fact label={t.price} value={product.price} />
        <Fact label={t.availability} value={product.availability} />
      </dl>
      <div className="inspect-card__actions">
        {product.room && (
          <a className="inspect-card__action" href={product.room.href}>
            {product.room.label}
          </a>
        )}
        {branch && (
          <a className="inspect-card__action" href={`/showrooms/${branch.slug}`}>
            {t.seeIn.replace('{branch}', branch.name)}
          </a>
        )}
        <a className="inspect-card__action inspect-card__action--quiet" href={mail}>
          {t.ask}
        </a>
      </div>
      <p className="inspect-card__hint">{t.hint}</p>
    </aside>
  );
}
