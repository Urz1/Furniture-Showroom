import { z } from 'zod';
import { categorySchema } from './schemas';

/**
 * The pieces page as a portfolio: Maika's six kinds of work, each a chapter with a short line,
 * what Maika makes in it and a set of photos.
 *
 * The photos are ILLUSTRATIVE (source "illustrative"): free stock from Unsplash
 * (assets-src/stock/stock.json, credited on the page), chosen to match what Maika's own videos
 * show (assets-src/maika/index.md). They are never presented as a named Maika piece; the page
 * says so. Replace them with Maika's own photography when it arrives (same shape, new src).
 *
 * The "makes" lists describe what can be seen in Maika's own videos (assets-src/maika); the
 * lines are copy for Maika to approve, like the story lines in copy.ts.
 */

const photoSchema = z.object({
  /** Source under assets-src, e.g. "stock/living-1.jpg" (processed by npm run assets:pieces). */
  src: z.string().regex(/^stock\/[a-z0-9-]+\.jpg$/),
  alt: z.string().min(10),
  /** The point to keep in view when a slot crops the photo (0..1 from the top-left). */
  focal: z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) }),
});
export type CollectionPhoto = z.infer<typeof photoSchema>;

const collectionSchema = z.object({
  source: z.literal('illustrative'),
  category: categorySchema.exclude(['workshop']),
  /** One line under the title. */
  line: z.string().min(1),
  /** What Maika makes in this collection (as seen in their own videos). */
  makes: z.array(z.string().min(1)).min(2),
  /** Lead photo first; 3 to 5 photos. */
  photos: z.array(photoSchema).min(3).max(5),
});
export type Collection = z.infer<typeof collectionSchema>;

const p = (name: string, alt: string, x = 0.5, y = 0.5): CollectionPhoto => ({
  src: `stock/${name}.jpg`,
  alt,
  focal: { x, y },
});

export const collections: Collection[] = collectionSchema.array().parse([
  {
    source: 'illustrative',
    category: 'living',
    line: 'Deep seats, soft curves and the tables that sit beside them.',
    makes: [
      'Curved and modular sofas',
      'Sofa sets',
      'Leather and bouclé armchairs',
      'Swivel and tub chairs',
      'Marble and gold coffee tables',
    ],
    photos: [
      p(
        'living-1',
        'A cream curved sectional sofa with marble coffee tables in a sunlit room',
        0.5,
        0.62,
      ),
      p('living-2', 'A cream armchair with a gold cushion by a window', 0.5, 0.5),
      p('living-3', 'A tufted ochre velvet armchair', 0.5, 0.55),
      p('living-4', 'The curved arm of a white sofa with soft cushions', 0.5, 0.55),
      p('living-5', 'Cream sofas around a round marble coffee table', 0.5, 0.6),
    ],
  },
  {
    source: 'illustrative',
    category: 'dining',
    line: 'Tables to gather round, and chairs to stay in.',
    makes: [
      'Marble-top dining tables',
      'Upholstered and bouclé chairs',
      'Banquettes',
      'Table settings',
    ],
    photos: [
      p('dining-1', 'An oval dining table with green upholstered chairs', 0.5, 0.62),
      p('dining-2', 'A dining table with six upholstered chairs under a white pendant', 0.5, 0.6),
      p('dining-3', 'A grey banquette with a round marble table', 0.5, 0.6),
      p('dining-4', 'A dining table with green velvet chairs under a brass pendant', 0.5, 0.55),
    ],
  },
  {
    source: 'illustrative',
    category: 'kitchens',
    line: 'Kitchens built to the room, from warm walnut to white gloss.',
    makes: [
      'Walnut and lacquered kitchens',
      'Islands and breakfast bars',
      'Pull-out pantries',
      'Lit glass cabinets',
    ],
    photos: [
      p('kitchen-1', 'A walnut kitchen with a white island and four wooden stools', 0.5, 0.55),
      p('kitchen-3', 'A run of walnut kitchen cabinets', 0.45, 0.5),
      p('kitchen-4', 'Open walnut shelving with white plates', 0.6, 0.45),
      p('kitchen-2', 'Walnut and white kitchen cabinetry with a brass tap', 0.5, 0.5),
    ],
  },
  {
    source: 'illustrative',
    category: 'office',
    line: 'Offices fitted out from the floor to the ceiling.',
    makes: [
      'Executive desks',
      'Boardroom tables',
      'Office cabinetry and shelving',
      'Slatted ceilings and media walls',
    ],
    photos: [
      p('office-4', 'An executive office with dark timber panelling and a tall window', 0.5, 0.55),
      p('office-1', 'An office with lit timber shelving behind the desk', 0.5, 0.55),
      p('office-2', 'A built-in timber desk and shelving', 0.5, 0.55),
      p('office-3', 'A meeting room with a long table and built-in shelving', 0.5, 0.55),
    ],
  },
  {
    source: 'illustrative',
    category: 'closets',
    line: 'Wardrobes made to measure, every drawer in its place.',
    makes: [
      'Floor-to-ceiling wardrobes',
      'Walk-in closets',
      'Glass-door cabinets',
      'Drawer and cubby inserts',
    ],
    photos: [
      p('closet-1', 'A lit walk-in wardrobe with shelves and drawers', 0.5, 0.5),
      p('closet-2', 'A walk-in wardrobe system with hanging rails and shelves', 0.5, 0.5),
      p('closet-3', 'A long run of fitted wardrobes', 0.5, 0.5),
    ],
  },
  {
    source: 'illustrative',
    category: 'details',
    line: 'The finishing pieces that make a room yours.',
    makes: ['Candle holders', 'Side tables', 'Vases and decor', 'Cushions'],
    photos: [
      p('detail-1', 'Three brass candlesticks', 0.5, 0.55),
      p('detail-4', 'A marble surface with a single cup', 0.5, 0.6),
      p('detail-2', 'Nesting side tables with marble tops and gold legs', 0.5, 0.55),
      p('detail-3', 'Candles in brass and glass holders', 0.5, 0.5),
    ],
  },
]);

/** The hero and closing photos (illustrative, like the collections'). */
export const pagePhotos = {
  hero: p('hero', 'A textured brown sofa in low evening sunlight', 0.55, 0.62),
  closing: p('closing', 'A bright living room with tall windows', 0.5, 0.6),
} as const;
