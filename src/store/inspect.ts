/**
 * Inspect-mode facade for the HTML overlay (room panels, the inspect card). Like storyControls it
 * imports nothing heavy, so it can live in the initial bundle; the showroom's Inspector registers
 * the real implementation when it mounts. Before that, requests wait in `pending` (a deep link
 * /?piece=slug arrives long before the showroom chunk has loaded).
 */

export interface InspectControls {
  /** Lift and inspect a piece by product slug. `returnFocus` gets focus back on close. */
  open: (slug: string, returnFocus?: HTMLElement | null) => void;
  /** Put the inspected piece back down and resume the story. */
  close: () => void;
  /** Keyboard focus on a piece's button: the piece gets the hover lift (null clears it). */
  hover: (slug: string | null) => void;
}

/** A piece asked for before the Inspector or the piece was ready (a deep link, or a button
 *  pressed while its room still mounts); it opens once it can. `returnFocus` is the button that
 *  asked, which gets focus back when the piece is put down. */
export const inspectRequest = {
  pending: null as string | null,
  returnFocus: null as HTMLElement | null,
};

/** Parks a request until the piece can be opened. */
export function requestInspect(slug: string, returnFocus: HTMLElement | null = null): void {
  inspectRequest.pending = slug;
  inspectRequest.returnFocus = returnFocus;
}

let impl: InspectControls | null = null;

export const inspectControls: InspectControls = {
  open: (slug, returnFocus) => {
    if (impl) impl.open(slug, returnFocus);
    else requestInspect(slug, returnFocus);
  },
  close: () => impl?.close(),
  hover: (slug) => impl?.hover(slug),
};

export function registerInspectControls(next: InspectControls | null): void {
  impl = next;
}

/** The URL query key for a deep-linked piece: /?piece=slug. */
export const PIECE_PARAM = 'piece';

/** The inspect card's measured rectangle and the viewport (CSS px), written by the card and read
 *  by the Inspector, which frames the piece in the space the card leaves. `version` bumps on
 *  every change. */
export const inspectLayout = {
  card: null as null | { x0: number; y0: number; x1: number; y1: number; vw: number; vh: number },
  version: 0,
};
