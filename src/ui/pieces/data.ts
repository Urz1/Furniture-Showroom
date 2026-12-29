/**
 * The pieces page's view of the content (server only): the collections in order, each with its
 * label, number and grid composition, the story stills for the process strip, and the photo
 * credits.
 */
import { collections, pagePhotos, type Collection } from '@/content/collections';
import { copy } from '@/content/copy';
import { ethiopicNumeral } from '@/content/format';
import type { Category } from '@/content/schemas';
import { IMAGE_URL, outputName, srcSet, stemOf } from '@/content/images';
import { imageEntry, type PagePhoto } from '@/ui/PieceImage';
import type { GalleryPhoto } from './gallery';
import { LAYOUTS, type Layout } from './layouts';

/** Element id of a collection's chapter (the chips, the index and the 3D inspect card link to
 *  it; the story page links /collections#room-<category>). */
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

/** The collections page (it was /pieces: next.config.ts redirects the old address). */
export const COLLECTIONS_HREF = '/collections';

/** Link that opens the contact form about a collection. */
export const askHref = (c: Category) => `${COLLECTIONS_HREF}?ask=${c}#contact`;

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

/** Every collection photo in page order, as the viewer and the shortlist need it. */
export const GALLERY: GalleryPhoto[] = COLLECTIONS.flatMap((c) =>
  c.photos.map((p) => {
    const e = imageEntry(p.src);
    const stem = stemOf(p.src);
    const mid = e.widths[Math.min(1, e.widths.length - 1)]!;
    return {
      id: stem,
      chapter: c.id,
      collection: c.label,
      category: c.category,
      alt: p.alt,
      width: e.width,
      height: e.height,
      avif: srcSet(stem, e.widths, 'avif'),
      webp: srcSet(stem, e.widths, 'webp'),
      src: `${IMAGE_URL}/${outputName(stem, mid, 'webp')}`,
      thumb: `${IMAGE_URL}/${outputName(stem, e.widths[0]!, 'webp')}`,
      blur: e.blur,
      color: e.color,
    };
  }),
);

/** Ids of every collection photo (the form and share links accept only these). */
export const GALLERY_IDS: string[] = GALLERY.map((g) => g.id);

/** Photo id -> its smallest thumbnail (the form's shortlist line). */
export const GALLERY_THUMBS: Record<string, string> = Object.fromEntries(
  GALLERY.map((g) => [g.id, g.thumb]),
);
