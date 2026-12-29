import type { Collection } from '@/content/collections';

/**
 * The editorial grid of each collection chapter on /collections: one bespoke composition per
 * collection, like the spreads of a printed portfolio. Photos are placed in collections.ts order
 * (lead first); each slot's shape suits the photo it holds (portrait, square, landscape), and the
 * photo is cropped around its focal point.
 *
 * Desktop (>= PLATE_GRID.desktopMin): a 12-column grid. `col`/`span` place a slot, `row`/`rows`
 * give its rows, `aspect` its shape, `shift` drops it below the row line (the stagger),
 * `end` sits it on the bottom of its row. The text block (title notes, makes list, ask link)
 * takes `aside`.
 * Phones: a 2-column grid; `m` is the slot's width in columns (1 or 2) and `mAspect` its shape.
 */
export interface Slot {
  col: number;
  span: number;
  row: number;
  rows?: number;
  aspect: string;
  /** Drop below the row line (rem). */
  shift?: number;
  /** Sit on the bottom of the row instead of the top. */
  end?: boolean;
  m: 1 | 2;
  mAspect: string;
}

export interface Layout {
  aside: { col: number; span: number; row: number };
  slots: Slot[];
}

/** Grid settings shared with pieces.css (keep the breakpoint in step with its media query). */
export const PLATE_GRID = {
  /** Width (px) from which the 12-column composition applies. */
  desktopMin: 900,
  /** Widest the grid gets (px): sizes are capped here. */
  maxWidth: 1440,
  /** Desktop columns. */
  columns: 12,
} as const;

/** Phone shapes: a tall lead and small pairs. */
const M_LEAD = '4 / 5';
const M_PAIR = '4 / 5';
const M_WIDE = '3 / 2';

export const LAYOUTS: Record<Collection['category'], Layout> = {
  // Text on the right; a tall lead, a second portrait under the text, a staggered pair, a wide
  // closing plate.
  living: {
    aside: { col: 9, span: 4, row: 1 },
    slots: [
      { col: 1, span: 7, row: 1, rows: 2, aspect: '4 / 5', m: 2, mAspect: M_LEAD },
      { col: 9, span: 4, row: 2, aspect: '3 / 4', end: true, m: 1, mAspect: M_PAIR },
      { col: 2, span: 4, row: 3, aspect: '4 / 5', shift: 4, m: 1, mAspect: M_PAIR },
      { col: 7, span: 5, row: 3, aspect: '4 / 5', shift: 10, m: 2, mAspect: M_LEAD },
      { col: 1, span: 12, row: 4, aspect: '21 / 9', shift: 4, m: 2, mAspect: M_WIDE },
    ],
  },
  // Mirrored: text on the left, a square lead on the right.
  dining: {
    aside: { col: 1, span: 4, row: 1 },
    slots: [
      { col: 6, span: 7, row: 1, rows: 2, aspect: '1 / 1', m: 2, mAspect: M_LEAD },
      { col: 1, span: 4, row: 2, aspect: '3 / 4', end: true, m: 1, mAspect: M_PAIR },
      { col: 2, span: 6, row: 3, aspect: '3 / 2', shift: 4, m: 1, mAspect: M_PAIR },
      { col: 8, span: 5, row: 3, aspect: '4 / 3', shift: 10, m: 2, mAspect: M_WIDE },
    ],
  },
  // A landscape lead, a portrait pair stepping down, a wide plate.
  kitchens: {
    aside: { col: 9, span: 4, row: 1 },
    slots: [
      { col: 1, span: 8, row: 1, rows: 2, aspect: '4 / 3', m: 2, mAspect: M_WIDE },
      { col: 9, span: 4, row: 2, aspect: '4 / 5', end: true, m: 1, mAspect: M_PAIR },
      { col: 1, span: 5, row: 3, aspect: '4 / 5', shift: 4, m: 1, mAspect: M_PAIR },
      { col: 6, span: 7, row: 3, aspect: '3 / 2', shift: 12, m: 2, mAspect: M_WIDE },
    ],
  },
  // The dark chapter: text on the left, a tall panelled office.
  office: {
    aside: { col: 1, span: 4, row: 1 },
    slots: [
      { col: 6, span: 7, row: 1, rows: 2, aspect: '4 / 5', m: 2, mAspect: M_LEAD },
      { col: 1, span: 4, row: 2, aspect: '3 / 4', end: true, m: 1, mAspect: M_PAIR },
      { col: 2, span: 4, row: 3, aspect: '3 / 4', shift: 4, m: 1, mAspect: M_PAIR },
      { col: 7, span: 6, row: 3, aspect: '3 / 2', shift: 12, m: 2, mAspect: M_WIDE },
    ],
  },
  // Three plates: a square lead, a landscape under the text, a cinematic run of wardrobes.
  closets: {
    aside: { col: 9, span: 4, row: 1 },
    slots: [
      { col: 1, span: 7, row: 1, rows: 2, aspect: '1 / 1', m: 2, mAspect: M_LEAD },
      { col: 9, span: 4, row: 2, aspect: '4 / 3', end: true, m: 2, mAspect: M_WIDE },
      { col: 3, span: 10, row: 3, aspect: '21 / 9', shift: 6, m: 2, mAspect: M_WIDE },
    ],
  },
  // Still lifes: small, quiet plates with room around them.
  details: {
    aside: { col: 1, span: 4, row: 1 },
    slots: [
      { col: 6, span: 6, row: 1, rows: 2, aspect: '4 / 5', m: 2, mAspect: M_LEAD },
      { col: 1, span: 4, row: 2, aspect: '4 / 5', end: true, m: 1, mAspect: M_PAIR },
      { col: 2, span: 6, row: 3, aspect: '4 / 3', shift: 4, m: 1, mAspect: M_PAIR },
      { col: 9, span: 4, row: 3, aspect: '1 / 1', shift: 12, m: 2, mAspect: M_WIDE },
    ],
  },
};

/** `sizes` for a slot: its share of the capped grid on desktop, half or all of a phone. */
export function slotSizes(s: Slot): string {
  const { desktopMin, maxWidth, columns } = PLATE_GRID;
  const share = s.span / columns;
  return [
    `(min-width: ${maxWidth}px) ${Math.round(share * maxWidth)}px`,
    `(min-width: ${desktopMin}px) ${Math.round(share * 100)}vw`,
    `${s.m * 50}vw`,
  ].join(', ');
}
