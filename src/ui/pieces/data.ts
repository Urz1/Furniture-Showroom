/**
 * The pieces page's view of the content (server only): the collections in order, each with its
 * label, number and grid composition, the story stills for the process strip, and the photo
 * credits.
 */
import { collections, pagePhotos, type Collection } from '@/content/collections';
import { copy } from '@/content/copy';
import { ethiopicNumeral } from '@/content/format';
import type { Category } from '@/content/schemas';
import { imageEntry, type PagePhoto } from '@/ui/PieceImage';
import { LAYOUTS, type Layout } from './layouts';

/** Element id of a collection's chapter (the chips, the index and the 3D inspect card link to
 *  it; the story page links /pieces#room-<category>). */
export const roomId = (c: Category) => `room-${c}`;

export interface CollectionView extends Collection {
  id: string;
  /** "01", "02"... */
  number: string;
  /** The same in Ethiopic numerals: "፩", "፪"... */
  ethiopicNumber: string;
  label: string;
  /** The collection's Amharic name (copy.amharic.categories). */
  amharic: string;
  layout: Layout;
}

export const COLLECTIONS: CollectionView[] = collections.map((c, i) => {
  const layout = LAYOUTS[c.category];
  if (layout.slots.length !== c.photos.length)
    throw new Error(`${c.category}: ${c.photos.length} photos, layout has ${layout.slots.length}`);
  return {
    ...c,
    id: roomId(c.category),
    number: String(i + 1).padStart(2, '0'),
    ethiopicNumber: ethiopicNumeral(i + 1),
    label: copy.categories[c.category],
    amharic: copy.amharic.categories[c.category],
    layout,
  };
});

/** Topics the contact form can be about (?ask=<category>). */
export const ASK_TOPICS = COLLECTIONS.map((c) => ({ slug: c.category, name: c.label }));

/** Link that opens the contact form about a collection. */
export const askHref = (c: Category) => `/pieces?ask=${c}#contact`;

export const HERO_IMAGE = pagePhotos.hero;
export const CLOSING_IMAGE = pagePhotos.closing;

/** Stills of the story (our own renders, assets-src/stills) for the "How we make it" strip. */
export const PROCESS_IMAGES: PagePhoto[] = [
  {
    src: 'stills/forest.png',
    alt: 'A misty forest at dawn, from the story',
    focal: { x: 0.5, y: 0.5 },
  },
  {
    src: 'stills/workshop.png',
    alt: 'A saw cutting a plank on a workbench, from the story',
    focal: { x: 0.5, y: 0.5 },
  },
  {
    src: 'stills/table.png',
    alt: 'A finished dining table in a sunlit room, from the story',
    focal: { x: 0.5, y: 0.5 },
  },
];

/** One line per photographer, with links to each of their photos used, in page order. */
export interface Credit {
  author: string;
  pages: string[];
}

export const CREDITS: Credit[] = (() => {
  const photos = [HERO_IMAGE, ...collections.flatMap((c) => c.photos), CLOSING_IMAGE];
  const by = new Map<string, string[]>();
  for (const p of photos) {
    const c = imageEntry(p.src).credit;
    if (!c) throw new Error(`No credit for ${p.src}`);
    by.set(c.author, [...(by.get(c.author) ?? []), c.page]);
  }
  return [...by].map(([author, pages]) => ({ author, pages }));
})();
