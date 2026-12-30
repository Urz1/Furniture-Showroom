/**
 * The photo viewer's and the shortlist's view of a photo: plain, serialisable data built on the
 * server (src/ui/pieces/data.ts, GALLERY) and handed to the client components. No content or
 * schema imports here, so the client bundle stays small.
 */
import { SHORTLIST_MAX } from './shortlistLimits';

export interface GalleryPhoto {
  /** Stable id: the photo's stem ("living-1"), also its key in the shortlist and in share links. */
  id: string;
  /** Element id of its collection's chapter ("room-living") and the collection's name. */
  chapter: string;
  collection: string;
  /** The collection's Amharic name (shown beside it in the viewer, lang="am"). */
  amharic: string;
  /** The collection's category, for "Ask about this" (?ask=<category>). */
  category: string;
  alt: string;
  /** The photo's caption: a short name and one line (collections.ts). */
  title: string;
  note: string;
  width: number;
  height: number;
  /** srcset per format, the fallback URL, the blur placeholder and the average colour. */
  avif: string;
  webp: string;
  src: string;
  thumb: string;
  blur: string;
  color: string;
}

/** Query parameter of a shared shortlist (/collections?saved=living-1,dining-2). */
export const SHARE_PARAM = 'saved';
/** Query parameter set by the tray's "Send to Maika": the form includes the shortlist. */
export const SEND_PARAM = 'send';
/** Query parameter that opens the form on a tab (?intent=visit), from the "ways to begin". */
export const INTENT_PARAM = 'intent';

/** Ids in a share link, kept only if they are real photos, at most `max`, without repeats. */
export function parseShared(
  value: string | null,
  known: ReadonlySet<string>,
  max = SHORTLIST_MAX,
): string[] {
  if (!value) return [];
  const out: string[] = [];
  for (const id of value.split(',')) {
    const v = id.trim();
    if (known.has(v) && !out.includes(v)) out.push(v);
    if (out.length >= max) break;
  }
  return out;
}
