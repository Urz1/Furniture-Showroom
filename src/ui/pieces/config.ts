/**
 * Timings and thresholds of the collections page's photo viewer, shortlist and visit booking.
 * Plain values, safe for client and server.
 */
export const VIEWER = {
  /** A horizontal drag this long (px) turns the page in the viewer; a downward one closes it. */
  swipePx: 48,
  /** ...and only if it is this many times longer along its axis than across it. */
  swipeRatio: 1.4,
  /** Photos either side of the open one that start loading in the background. */
  preload: 1,
  /** Width the viewer asks for (sizes): the full viewport. */
  sizes: '100vw',
} as const;

export const SHORTLIST_UI = {
  /** How long "Link copied" stays on the Share button (ms). */
  copiedMs: 2200,
  /** Thumbnails shown in the form's shortlist line before "+n". */
  formThumbs: 5,
} as const;

/** The days a visitor can ask to visit: from tomorrow to about a month out. */
export const VISIT = {
  minDaysAhead: 1,
  maxDaysAhead: 30,
  /** The server accepts a day or two either side (visitors' clocks and time zones differ). */
  serverSlackDays: 2,
} as const;

/** A day `days` from `from` as YYYY-MM-DD in local time (what <input type="date"> uses). */
export function isoDay(from: Date, days: number): string {
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate() + days);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** What a visitor can want from the contact form (its tabs), in order. */
export const CONTACT_INTENTS = ['ask', 'visit', 'project'] as const;
export type ContactIntent = (typeof CONTACT_INTENTS)[number];
/** Times of day a visit can be asked for. */
export const VISIT_TIMES = ['morning', 'afternoon', 'evening'] as const;
/** When a project is needed. */
export const PROJECT_WHENS = ['soon', 'months', 'planning'] as const;

/** The landing sections of /collections (src/ui/pieces/Landing.tsx, Reel.tsx). */
export const LANDING = {
  /** Seconds each photo of the hero reel stays before the next fades in. */
  reelSeconds: 6,
  /** Width (px) a materials swatch is drawn at before its zoom: sizes asks for this times zoom. */
  swatchPx: 260,
  /** `sizes` of a services card's photo. */
  serviceSizes: '(min-width: 900px) 30vw, 90vw',
} as const;
