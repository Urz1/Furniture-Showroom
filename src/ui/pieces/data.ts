/**
 * The pieces page's view of the content (server only): rooms in order, each piece with only the
 * facts that are known. Unknown client facts (FILL markers) are left out, never shown or guessed;
 * the price reads "Ask for price" until there is one.
 */
import { copy } from '@/content/copy';
import { known, shown } from '@/content/fill';
import { formatAvailability, formatPrice, formatSize, formatWood } from '@/content/format';
import { products } from '@/content/products';
import { categorySchema, type Category, type Product, type ProductImage } from '@/content/schemas';

/** Rooms on the page, in order: every category but the process one ("workshop" is the strip). */
export const ROOM_ORDER: Category[] = categorySchema.options.filter((c) => c !== 'workshop');

/** Element id of a room's section (chips and the 3D inspect card link to it). */
export const roomId = (c: Category) => `room-${c}`;

export interface PieceView {
  slug: string;
  name: string;
  category: Category;
  categoryLabel: string;
  facts: { label: string; value: string }[];
  price: string;
  images: ProductImage[];
}

export function pieceView(p: Product): PieceView {
  const t = copy.inspect;
  const facts = [
    { label: t.wood, value: formatWood(p) },
    { label: t.size, value: formatSize(p) },
    { label: t.finish, value: known(p.finish) },
    { label: t.availability, value: formatAvailability(p) },
  ].filter((f): f is { label: string; value: string } => !!f.value);
  return {
    slug: p.slug,
    name: shown(p.name) ?? copy.categories[p.category],
    category: p.category,
    categoryLabel: copy.categories[p.category],
    facts,
    price: formatPrice(p.priceEtb) ?? t.askPrice,
    images: p.images,
  };
}

export interface RoomView {
  id: string;
  category: Category;
  label: string;
  pieces: PieceView[];
}

/** Rooms with at least one piece, in ROOM_ORDER. */
export const ROOMS: RoomView[] = ROOM_ORDER.map((c) => ({
  id: roomId(c),
  category: c,
  label: copy.categories[c],
  pieces: products.filter((p) => p.category === c).map(pieceView),
})).filter((r) => r.pieces.length > 0);

export function findPiece(slug: string): PieceView | null {
  const p = products.find((x) => x.slug === slug);
  return p ? pieceView(p) : null;
}

/** The hero photo: Maika's sign over the lit showroom floor (frame 48), shown whole. */
export const HERO_IMAGE = {
  src: 'maika/48-maika-sign-full-showroom-hero.png',
  alt: 'The Maika Furniture sign, Since 1987, over the lit showroom floor',
  focal: { x: 0.5, y: 0.4 },
} as const;

/** Stills of the story (our own renders, assets-src/stills) for the "How we make it" strip. */
export const PROCESS_IMAGES = [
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
] as const;
