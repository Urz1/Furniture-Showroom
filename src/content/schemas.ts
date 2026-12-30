import { z } from 'zod';
import { fillable } from './fill';

/**
 * Where a content record comes from. "demo" = invented demo brand (see CLAUDE.md, Demo mode).
 * "client" = the real client: each value is theirs, or a FILL marker (fill.ts) until they supply it
 * (fill.ts). scripts/check-fills.ts lists every "demo" record and every marker.
 */
export const sourceSchema = z.enum(['demo', 'client']);
export type Source = z.infer<typeof sourceSchema>;

const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'kebab-case slug');

/** Latitude/longitude of an area centre. Never a street address that could belong to a real shop. */
export const coordinatesSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

export const brandSchema = z.object({
  source: sourceSchema,
  /** Client mode only: true once the client has signed the site off. Until then every page stays
   *  noindex (src/app/layout.tsx). Demo content is always noindex. */
  signedOff: z.boolean(),
  name: z.string().min(1),
  /** Text set as the wordmark, and an optional small line under it ("Furniture"). */
  wordmark: z.string().min(1),
  wordmarkSub: z.string().min(1).optional(),
  /** The client's master logo file (public/ path), or a marker until it arrives: the redraw in
   *  src/ui/MaikaLogo.tsx stands in. */
  logo: fillable(z.string().startsWith('/')),
  tagline: z.string().min(1),
  /** The year the house was founded, where the client shows it (optional). */
  founded: z.number().int().min(1800).max(2100).optional(),
  /** One line describing how the brand speaks; guides all copy. */
  voice: z.string().min(1),
  city: z.object({
    name: fillable(z.string().min(1)),
    country: z.string().min(1),
    center: coordinatesSchema,
  }),
  contact: z.object({
    email: fillable(z.email()),
    site: fillable(z.url()),
    /** Shown as text. When phoneIsDemo is true it must never be rendered as a tel: link. */
    phoneDisplay: fillable(z.string().min(1)),
    phoneIsDemo: z.boolean(),
    /** Where the contact form posts. "stub" = no real endpoint yet (sends nothing). */
    formEndpoint: z.union([z.literal('stub'), z.url()]),
    /** Social accounts. `url` null = shown as text only (demo handles are never linked). */
    socials: fillable(
      z.array(
        z.object({ label: z.string().min(1), handle: z.string().min(1), url: z.url().nullable() }),
      ),
    ),
  }),
});
export type Brand = z.infer<typeof brandSchema>;

export const roomThemeSchema = z.enum(['dining', 'living', 'bedroom', 'office']);
export type RoomTheme = z.infer<typeof roomThemeSchema>;

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'HH:MM');

const hoursSchema = z.array(z.object({ days: z.string().min(1), open: time, close: time })).min(1);

/** A real showroom of the client's. Each fact may still be a marker. */
export const branchSchema = z.object({
  source: sourceSchema,
  slug,
  name: fillable(z.string().min(1)),
  /** Neighbourhood name. */
  area: fillable(z.string().min(1)),
  address: fillable(z.string().min(1)),
  coordinates: fillable(coordinatesSchema),
  hours: fillable(hoursSchema),
});
export type Branch = z.infer<typeof branchSchema>;

/**
 * The fixed piece categories, in the order the pieces page shows its rooms. "workshop" is the
 * process (how a piece is made), not something to buy.
 */
export const categorySchema = z.enum([
  'living',
  'dining',
  'kitchens',
  'office',
  'closets',
  'details',
  'workshop',
]);
export type Category = z.infer<typeof categorySchema>;

/** One photo of a piece. `src` is the original frame under assets-src/ ("maika/<file>.png");
 *  npm run assets:pieces derives the AVIF/WebP sizes and the blur placeholder from it. */
export const productImageSchema = z.object({
  src: z.string().regex(/^[a-z0-9-]+\/[^/]+\.(png|jpe?g)$/, 'a frame under assets-src/'),
  /** What the photo shows, for screen readers: visible facts only, never a claim. */
  alt: z.string().min(1),
  /** Pixel size of the original. */
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  /** Where the piece sits in the frame (0..1 from the top-left): crops keep this point in view. */
  focal: z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) }),
});
export type ProductImage = z.infer<typeof productImageSchema>;

export const productSchema = z.object({
  source: sourceSchema,
  slug,
  /** Branch slugs it can be seen in: none (made to order, an installed project) or several. */
  branches: z.array(slug),
  /** Display name. May pair a FILL marker with a working label, e.g. "(kitchen 1)". */
  name: z.string().min(1),
  category: categorySchema,
  /** Photos, the cover first. */
  images: z.array(productImageSchema).min(1),
  wood: fillable(z.object({ species: z.string().min(1), localName: z.string().optional() })),
  /** Outer dimensions in centimetres. */
  dimensionsCm: fillable(
    z.object({
      width: z.number().positive(),
      depth: z.number().positive(),
      height: z.number().positive(),
    }),
  ),
  finish: fillable(z.string().min(1)),
  priceEtb: fillable(z.number().int().positive()),
  availability: fillable(z.enum(['in-stock', 'made-to-order'])),
  description: fillable(z.string().min(1)),
});
export type Product = z.infer<typeof productSchema>;

/**
 * Set dressing for the 3D story (src/content/staging.ts): the showroom rooms the camera walks
 * through, the pieces standing in them and the hero table. Sizes and woods shape the models and
 * their shaders; none of it is a client fact, so it is never shown as text (no names, prices or
 * places). `coordinates` only frame the city finale's camera; they are not showrooms.
 */
export const stagingRoomSchema = z.object({
  source: z.literal('staging'),
  slug,
  theme: roomThemeSchema,
  coordinates: coordinatesSchema,
});
export type StagingRoom = z.infer<typeof stagingRoomSchema>;

export const stagingPieceSchema = z.object({
  source: z.literal('staging'),
  slug,
  /** Staging room slug it stands in. */
  room: slug,
  /** Kind of piece ("Dining table"): picks its spot in the room and is its only visible label. */
  category: z.string().min(1),
  /** Wood the shader and the 3D finish imitate. */
  wood: z.object({ species: z.string().min(1), localName: z.string().optional() }),
  /** Outer dimensions in centimetres (the model's size). */
  dimensionsCm: z.object({
    width: z.number().positive(),
    depth: z.number().positive(),
    height: z.number().positive(),
  }),
});
export type StagingPiece = z.infer<typeof stagingPieceSchema>;

/** Text with Ethiopic script in it (U+1200 to U+139F), checked so a Latin slip never shows. */
const ethiopic = z
  .string()
  .min(1)
  .regex(/[\u1200-\u139f]/u, 'expected Ethiopic script');

/** One short story line. `beat` is an id from STORY_LINES in src/story/timeline.ts. */
export const storyLineSchema = z.object({ beat: z.string().min(1), text: z.string().min(1) });

export const copySchema = z.object({
  source: sourceSchema,
  siteTitle: z.string().min(1),
  siteDescription: z.string().min(1),
  demoLabel: z.string().min(1),
  skipStory: z.string().min(1),
  progressLabel: z.string().min(1),
  /** How to begin, under the Amharic welcome at the top of the story (src/ui/StoryOpening.tsx). */
  opening: z.object({
    hint: z.string().min(1),
    hintTouch: z.string().min(1),
    /** The second way in, under the hint: straight to /collections. */
    browse: z.string().min(1),
  }),
  /** Sound toggle: button label and its two states. */
  sound: z.object({ label: z.string().min(1), on: z.string().min(1), off: z.string().min(1) }),
  storyLines: z.array(storyLineSchema).min(1),
  /** Shown once over the exploded table: it can be orbited by drag. */
  orbitHint: z.string().min(1),
  /** Category names, as the pieces page and the cards show them. */
  categories: z.record(categorySchema, z.string().min(1)),
  /** The showroom walk's room overlay: the link to each branch's page and a name per theme. */
  showroom: z.object({
    visit: z.string().min(1),
    themes: z.record(roomThemeSchema, z.string().min(1)),
    /** "Room 2 of 4": {n} and {total} are filled in. */
    count: z.string().min(1),
    /** Each room panel's link to the matching collection on /collections. */
    collection: z.string().min(1),
  }),
  /** The band after the story that opens the collections (src/ui/CollectionsTeaser.tsx). */
  teaser: z.object({
    eyebrow: z.string().min(1),
    heading: z.string().min(1),
    text: z.string().min(1),
    cta: z.string().min(1),
  }),
  /** Inspect mode: the piece buttons in each room panel and the inspect card. {name} and
   *  {branch} are filled in. */
  inspect: z.object({
    pieces: z.string().min(1),
    open: z.string().min(1),
    close: z.string().min(1),
    wood: z.string().min(1),
    size: z.string().min(1),
    finish: z.string().min(1),
    price: z.string().min(1),
    availability: z.string().min(1),
    units: z.string().min(1),
    seeIn: z.string().min(1),
    ask: z.string().min(1),
    /** Shown where a price is still to be supplied. */
    askPrice: z.string().min(1),
    askSubject: z.string().min(1),
    hint: z.string().min(1),
  }),
  /** Labels on the exploded diagram (sparingly: one per part group). */
  diagram: z.object({
    top: z.string().min(1),
    apron: z.string().min(1),
    joint: z.string().min(1),
    leg: z.string().min(1),
  }),
  /** City finale: the branch markers on the map ({name} = branch name). */
  city: z.object({
    markers: z.string().min(1),
    open: z.string().min(1),
    hours: z.string().min(1),
    directions: z.string().min(1),
    call: z.string().min(1),
    close: z.string().min(1),
    /** Accessible name of the real map, and the hint shown once the visitor can move it. */
    mapRegion: z.string().min(1),
    mapHint: z.string().min(1),
  }),
  /** The contact section after the story. */
  contact: z.object({
    heading: z.string().min(1),
    intro: z.string().min(1),
    name: z.string().min(1),
    email: z.string().min(1),
    message: z.string().min(1),
    branch: z.string().min(1),
    anyBranch: z.string().min(1),
    send: z.string().min(1),
    sending: z.string().min(1),
    sent: z.string().min(1),
    invalid: z.string().min(1),
    emailLabel: z.string().min(1),
    phoneLabel: z.string().min(1),
    socialsLabel: z.string().min(1),
    showrooms: z.string().min(1),
    /** "About: {name}" above the form when it was opened from a piece. */
    about: z.string().min(1),
    /** Prefilled message for a piece: {name} is filled in. */
    askMessage: z.string().min(1),
    /** The form's three tabs: a question, a showroom visit, a project. */
    intents: z.object({
      label: z.string().min(1),
      ask: z.string().min(1),
      visit: z.string().min(1),
      project: z.string().min(1),
    }),
    /** Book a visit: a day and a part of the day (the showroom confirms the time; its hours are
     *  not known yet, so no time slots are offered). */
    visit: z.object({
      day: z.string().min(1),
      time: z.string().min(1),
      times: z.object({
        morning: z.string().min(1),
        afternoon: z.string().min(1),
        evening: z.string().min(1),
      }),
      note: z.string().min(1),
    }),
    /** Plan a project: the room and the timing. */
    project: z.object({
      room: z.string().min(1),
      when: z.string().min(1),
      whens: z.object({
        soon: z.string().min(1),
        months: z.string().min(1),
        planning: z.string().min(1),
      }),
    }),
    /** Message label when a message is not required (visit, project). */
    optionalMessage: z.string().min(1),
    /** Above the form when it carries the visitor's shortlist ({n} photos), and its message. */
    shortlistAbout: z.string().min(1),
    shortlistAboutOne: z.string().min(1),
    shortlistMessage: z.string().min(1),
  }),
  /** The main navigation (story and pieces pages). */
  nav: z.object({
    label: z.string().min(1),
    story: z.string().min(1),
    pieces: z.string().min(1),
    contact: z.string().min(1),
  }),
  /** The pieces page (/collections): hero, collections index and chapters, closing, process strip,
   *  photo viewer and shortlist. */
  pieces: z.object({
    title: z.string().min(1),
    description: z.string().min(1),
    /** Small line over the hero headline. */
    eyebrow: z.string().min(1),
    heroLine: z.string().min(1),
    heroSub: z.string().min(1),
    scrollCue: z.string().min(1),
    /** The statement beside the collections index. */
    intro: z.string().min(1),
    indexLabel: z.string().min(1),
    /** Label of the sticky collection bar, and its first chip. */
    filterLabel: z.string().min(1),
    all: z.string().min(1),
    makesLabel: z.string().min(1),
    /** "Ask about {name}": prefills the contact form with the collection. */
    askAbout: z.string().min(1),
    /** Says the photos are illustrative (shown in the hero, the closing band and the footer). */
    illustrative: z.string().min(1),
    closing: z.object({ line: z.string().min(1), text: z.string().min(1), cta: z.string().min(1) }),
    /** The "How we make it" strip: heading, the three steps and the link to the story. */
    process: z.object({
      heading: z.string().min(1),
      steps: z.array(z.object({ title: z.string().min(1), text: z.string().min(1) })).length(3),
      link: z.string().min(1),
    }),
    /** Link from the 3D inspect card to the matching collection on /collections. */
    seeRoom: z.string().min(1),
    /** The full-screen photo viewer ({name}, {n}, {total} are filled in). */
    gallery: z.object({
      open: z.string().min(1),
      close: z.string().min(1),
      previous: z.string().min(1),
      next: z.string().min(1),
      counter: z.string().min(1),
      ask: z.string().min(1),
      hint: z.string().min(1),
    }),
    /** The landing sections around the chapters: menu, hero reel, facts, spots on the lead
     *  photos, materials, services, the ways to begin, showrooms and the footer. {n} and {name}
     *  are filled in. */
    landing: z.object({
      nav: z.object({
        collections: z.string().min(1),
        materials: z.string().min(1),
        services: z.string().min(1),
        showrooms: z.string().min(1),
        contact: z.string().min(1),
        menu: z.string().min(1),
      }),
      heroCta: z.string().min(1),
      heroVisit: z.string().min(1),
      /** Accessible name of the hero's turning photos. */
      reelLabel: z.string().min(1),
      facts: z.object({
        label: z.string().min(1),
        since: z.string().min(1),
        sinceText: z.string().min(1),
        years: z.string().min(1),
        yearsText: z.string().min(1),
        collections: z.string().min(1),
        collectionsText: z.string().min(1),
        showrooms: z.string().min(1),
        showroomsText: z.string().min(1),
      }),
      spots: z.object({
        label: z.string().min(1),
        open: z.string().min(1),
        ask: z.string().min(1),
        close: z.string().min(1),
      }),
      materials: z.object({
        eyebrow: z.string().min(1),
        heading: z.string().min(1),
        text: z.string().min(1),
      }),
      services: z.object({
        eyebrow: z.string().min(1),
        heading: z.string().min(1),
        items: z
          .array(
            z.object({
              title: z.string().min(1),
              text: z.string().min(1),
              link: z.string().min(1),
            }),
          )
          .length(3),
      }),
      /** The three ways to begin, one per tab of the contact form (ask, visit, project). */
      start: z.object({
        heading: z.string().min(1),
        texts: z.object({
          ask: z.string().min(1),
          visit: z.string().min(1),
          project: z.string().min(1),
        }),
      }),
      showrooms: z.object({
        eyebrow: z.string().min(1),
        heading: z.string().min(1),
        text: z.string().min(1),
        directions: z.string().min(1),
        visit: z.string().min(1),
      }),
      footer: z.object({
        explore: z.string().min(1),
        visit: z.string().min(1),
        story: z.string().min(1),
        top: z.string().min(1),
      }),
    }),
    /** The shortlist: saving photos, the tray, sending it and sharing it. */
    shortlist: z.object({
      save: z.string().min(1),
      saved: z.string().min(1),
      saveLabel: z.string().min(1),
      unsaveLabel: z.string().min(1),
      open: z.string().min(1),
      title: z.string().min(1),
      empty: z.string().min(1),
      note: z.string().min(1),
      send: z.string().min(1),
      share: z.string().min(1),
      copied: z.string().min(1),
      shareTitle: z.string().min(1),
      clear: z.string().min(1),
      close: z.string().min(1),
      shared: z.string().min(1),
      keep: z.string().min(1),
    }),
  }),
  /** Amharic accents beside the English (always marked lang="am"): a greeting, the chapter and
   *  collection names, the city. Words only, never claims. `pattern` credits the tibeb border
   *  ornament (src/ui/Tibeb.tsx). */
  amharic: z.object({
    welcome: ethiopic,
    city: ethiopic,
    chapters: z.object({
      forest: ethiopic,
      grain: ethiopic,
      workshop: ethiopic,
      tableReveal: ethiopic,
      showroom: ethiopic,
      city: ethiopic,
    }),
    categories: z.record(categorySchema, ethiopic),
    /** The Ethiopian calendar's year mark after a year: "2019 ዓ.ም." */
    yearMark: ethiopic,
    pattern: z.string().min(1),
  }),
});
export type Copy = z.infer<typeof copySchema>;
