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

/** A point of interest on a photo: a dot that opens a short card about the piece under it. */
const spotSchema = z.object({
  /** Where the piece is in the whole (uncropped) photo, 0..1 from the top-left. */
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
  title: z.string().min(1),
  note: z.string().min(1),
});
export type PhotoSpot = z.infer<typeof spotSchema>;

const photoSchema = z.object({
  /** Source under assets-src, e.g. "stock/living-1.jpg" (processed by npm run assets:pieces). */
  src: z.string().regex(/^stock\/[a-z0-9-]+\.jpg$/),
  alt: z.string().min(10),
  /** The point to keep in view when a slot crops the photo (0..1 from the top-left). */
  focal: z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) }),
  /** What the photo shows, as a caption: a short name and one line about it. They describe the
   *  style in the (illustrative) photo, never a named Maika product with facts of its own. */
  title: z.string().min(1),
  note: z.string().min(1).max(140),
  /** Dots on the pieces in the photo (lead photos only). */
  spots: z.array(spotSchema).max(3).optional(),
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

interface Caption {
  title: string;
  note: string;
  spots?: PhotoSpot[];
}

const p = (name: string, alt: string, x: number, y: number, c: Caption): CollectionPhoto => ({
  src: `stock/${name}.jpg`,
  alt,
  focal: { x, y },
  ...c,
});

// Titles, notes and spots are copy for Maika to approve: they say what the photo shows.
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
        {
          title: 'Modular sectional',
          note: 'A long, low sofa that turns the corner, with deep seats and loose cushions.',
          spots: [
            {
              x: 0.42,
              y: 0.44,
              title: 'Modular sofa',
              note: 'Seats that join to fit the room: straight runs, corners and an open end.',
            },
            {
              x: 0.3,
              y: 0.66,
              title: 'Marble coffee tables',
              note: 'Two soft-cornered marble tops at different heights, on dark round bases.',
            },
          ],
        },
      ),
      p('living-2', 'A cream armchair with a gold cushion by a window', 0.5, 0.5, {
        title: 'Tub armchair',
        note: 'A rounded cream chair with a low back that wraps around you.',
      }),
      p('living-3', 'A tufted ochre velvet armchair', 0.5, 0.55, {
        title: 'Tufted velvet armchair',
        note: 'Deep-buttoned ochre velvet, rolled arms and a carved wooden frame.',
      }),
      p('living-4', 'The curved arm of a white sofa with soft cushions', 0.5, 0.55, {
        title: 'The curve of an arm',
        note: 'A soft, rounded sofa arm in cream, stitched in fine channels.',
      }),
      p('living-5', 'Cream sofas around a round marble coffee table', 0.5, 0.6, {
        title: 'Marble drum table',
        note: 'A round marble table veined in gold, set between cream sofas.',
      }),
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
      p('dining-1', 'An oval dining table with green upholstered chairs', 0.5, 0.62, {
        title: 'Oval dining table',
        note: 'A pale stone top on two timber pillars, with shell-back chairs in sage and cream.',
        spots: [
          {
            x: 0.6,
            y: 0.56,
            title: 'Oval dining table',
            note: 'A pale stone top with rounded ends, standing on two timber pillars.',
          },
          {
            x: 0.22,
            y: 0.6,
            title: 'Shell-back chair',
            note: 'A channelled velvet back and seat on slim black legs.',
          },
        ],
      }),
      p('dining-2', 'A dining table with six upholstered chairs under a white pendant', 0.5, 0.6, {
        title: 'Table for six',
        note: 'A light table with rounded bouclé chairs, under a white pendant.',
      }),
      p('dining-3', 'A grey banquette with a round marble table', 0.5, 0.6, {
        title: 'Banquette and bistro table',
        note: 'A channelled grey banquette and a round marble table: dinner in a corner.',
      }),
      p('dining-4', 'A dining table with green velvet chairs under a brass pendant', 0.5, 0.55, {
        title: 'Velvet dining chairs',
        note: 'Green velvet chairs around a long table, under a brass pendant.',
      }),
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
      p('kitchen-1', 'A walnut kitchen with a white island and four wooden stools', 0.5, 0.55, {
        title: 'Walnut kitchen and island',
        note: 'Walnut-grain cabinets from floor to ceiling, a white island and four stools.',
        spots: [
          {
            x: 0.5,
            y: 0.66,
            title: 'Island and breakfast bar',
            note: 'A white top that wraps down to the floor, with room for four stools.',
          },
          {
            x: 0.82,
            y: 0.46,
            title: 'Tall walnut cabinets',
            note: 'Full-height doors from the floor to the ceiling, the fridge set in between.',
          },
        ],
      }),
      p('kitchen-3', 'A run of walnut kitchen cabinets', 0.45, 0.5, {
        title: 'Walnut cabinet run',
        note: 'Long walnut-grain fronts beside a steel fridge.',
      }),
      p('kitchen-4', 'Open walnut shelving with white plates', 0.6, 0.45, {
        title: 'Open shelving',
        note: 'Dark walnut shelves for the everyday plates, over white tiles.',
      }),
      p('kitchen-2', 'Walnut and white kitchen cabinetry with a brass tap', 0.5, 0.5, {
        title: 'Walnut and white',
        note: 'White wall units over walnut, with a brass tap at the sink.',
      }),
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
      p('office-4', 'An executive office with dark timber panelling and a tall window', 0.5, 0.55, {
        title: 'Executive office',
        note: 'Timber panelling, a glass-topped desk and a leather chair by the window.',
        spots: [
          {
            x: 0.42,
            y: 0.72,
            title: 'Executive desk',
            note: 'A glass top on a curved timber base, with a drawer pedestal.',
          },
          {
            x: 0.9,
            y: 0.45,
            title: 'Panelled cabinetry',
            note: 'Timber walls with glass-fronted cabinets built in.',
          },
        ],
      }),
      p('office-1', 'An office with lit timber shelving behind the desk', 0.5, 0.55, {
        title: 'Lit shelving wall',
        note: 'Warm-lit timber shelves behind a white desk.',
      }),
      p('office-2', 'A built-in timber desk and shelving', 0.5, 0.55, {
        title: 'Built-in desk',
        note: 'A long timber desk and open shelving, fitted along one wall.',
      }),
      p('office-3', 'A meeting room with a long table and built-in shelving', 0.5, 0.55, {
        title: 'Boardroom',
        note: 'A long meeting table, framed by built-in shelving and a media wall.',
      }),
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
      p('closet-1', 'A lit walk-in wardrobe with shelves and drawers', 0.5, 0.5, {
        title: 'Walk-in wardrobe',
        note: 'Lit shelves, hanging rails and a drawer unit at the centre.',
        spots: [
          {
            x: 0.44,
            y: 0.7,
            title: 'Drawer tower',
            note: 'Shallow drawers under a lit top, for the things that fold.',
          },
          {
            x: 0.66,
            y: 0.36,
            title: 'Hanging rails',
            note: 'Rails under lit shelves, from wall to wall.',
          },
        ],
      }),
      p('closet-2', 'A walk-in wardrobe system with hanging rails and shelves', 0.5, 0.5, {
        title: 'Walk-in closet system',
        note: 'Open shelving, rails, drawers and baskets, wall to wall.',
      }),
      p('closet-3', 'A long run of fitted wardrobes', 0.5, 0.5, {
        title: 'Fitted wardrobe run',
        note: 'A long wall of fitted wardrobes and drawers, lit from above.',
      }),
    ],
  },
  {
    source: 'illustrative',
    category: 'details',
    line: 'The finishing pieces that make a room yours.',
    makes: ['Candle holders', 'Side tables', 'Vases and decor', 'Cushions'],
    photos: [
      p('detail-1', 'Three brass candlesticks', 0.5, 0.55, {
        title: 'Brass candlesticks',
        note: 'Three tall brass candlesticks in graded heights.',
      }),
      p('detail-4', 'A marble surface with a single cup', 0.5, 0.6, {
        title: 'Marble',
        note: 'White marble with soft grey veins, and room for a single cup.',
      }),
      p('detail-2', 'Nesting side tables with marble tops and gold legs', 0.5, 0.55, {
        title: 'Nesting side tables',
        note: 'Two marble tops on gold frames, one tucked under the other.',
      }),
      p('detail-3', 'Candles in brass and glass holders', 0.5, 0.5, {
        title: 'Candle holders',
        note: 'Brass and coloured glass, for a table that is set.',
      }),
    ],
  },
]);

/**
 * The materials band: what Maika's pieces are made in, each shown as a close crop of one of the
 * photos above. Only materials named in the "makes" lists or seen on Maika's own pieces
 * (products.ts: the velvet and leather armchairs). Copy for Maika to approve.
 */
const materialSchema = z.object({
  name: z.string().min(1),
  note: z.string().min(1),
  /** The photo to crop and the point to zoom on (0..1), and how far (1 = the whole photo). */
  photo: z.string().regex(/^stock\/[a-z0-9-]+\.jpg$/),
  at: z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) }),
  zoom: z.number().min(1).max(4),
});
export type Material = z.infer<typeof materialSchema>;

export const materials: Material[] = materialSchema.array().parse([
  {
    name: 'Walnut',
    note: 'Warm, dark grain for kitchens, shelving and panelling.',
    photo: 'stock/kitchen-3.jpg',
    at: { x: 0.04, y: 0.3 },
    zoom: 3,
  },
  {
    name: 'Marble',
    note: 'Cool, veined stone for table tops and surfaces.',
    photo: 'stock/detail-4.jpg',
    at: { x: 0.35, y: 0.75 },
    zoom: 2,
  },
  {
    name: 'Bouclé',
    note: 'A looped, nubby weave for sofas and armchairs.',
    photo: 'stock/hero.jpg',
    at: { x: 0.45, y: 0.72 },
    zoom: 2.6,
  },
  {
    name: 'Velvet',
    note: 'Soft, deep colour for armchairs and dining chairs.',
    photo: 'stock/living-3.jpg',
    at: { x: 0.55, y: 0.35 },
    zoom: 2.4,
  },
  {
    name: 'Leather',
    note: 'For armchairs and office seating.',
    photo: 'stock/office-4.jpg',
    at: { x: 0.8, y: 0.66 },
    zoom: 3.6,
  },
  {
    name: 'Brass and gold',
    note: 'Frames, legs and the finishing touches.',
    photo: 'stock/detail-1.jpg',
    at: { x: 0.62, y: 0.7 },
    zoom: 2.4,
  },
]);

/** The hero and closing photos (illustrative, like the collections'). */
export const pagePhotos = {
  hero: {
    src: 'stock/hero.jpg',
    alt: 'A textured brown sofa in low evening sunlight',
    focal: { x: 0.55, y: 0.62 },
  },
  closing: {
    src: 'stock/closing.jpg',
    alt: 'A bright living room with tall windows',
    focal: { x: 0.5, y: 0.6 },
  },
} as const;
