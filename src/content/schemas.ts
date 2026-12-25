import { z } from 'zod';

/**
 * Where a content record comes from. "demo" = invented demo brand (see CLAUDE.md, Demo mode).
 * "client" = supplied and approved by the real client. scripts/check-fills.ts lists every "demo".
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
  name: z.string().min(1),
  /** Text set as the SVG wordmark. */
  wordmark: z.string().min(1),
  tagline: z.string().min(1),
  /** One line describing how the brand speaks; guides all copy. */
  voice: z.string().min(1),
  city: z.object({
    name: z.string().min(1),
    country: z.string().min(1),
    center: coordinatesSchema,
  }),
  contact: z.object({
    email: z.email(),
    site: z.url(),
    /** Shown as text. When phoneIsDemo is true it must never be rendered as a tel: link. */
    phoneDisplay: z.string().min(1),
    phoneIsDemo: z.boolean(),
    /** Where the contact form posts. "stub" = no real endpoint (demo). */
    formEndpoint: z.union([z.literal('stub'), z.url()]),
    /** Social accounts. `url` null = shown as text only (demo handles are never linked). */
    socials: z.array(
      z.object({ label: z.string().min(1), handle: z.string().min(1), url: z.url().nullable() }),
    ),
  }),
});
export type Brand = z.infer<typeof brandSchema>;

export const roomThemeSchema = z.enum(['dining', 'living', 'bedroom', 'office']);
export type RoomTheme = z.infer<typeof roomThemeSchema>;

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'HH:MM');

export const branchSchema = z.object({
  source: sourceSchema,
  slug,
  name: z.string().min(1),
  theme: roomThemeSchema,
  /** Neighbourhood name, also used as the displayed address. */
  area: z.string().min(1),
  address: z.string().min(1),
  coordinates: coordinatesSchema,
  hours: z.array(z.object({ days: z.string().min(1), open: time, close: time })).min(1),
});
export type Branch = z.infer<typeof branchSchema>;

export const productSchema = z.object({
  source: sourceSchema,
  slug,
  /** Branch slug this piece is shown in. */
  branch: slug,
  name: z.string().min(1),
  category: z.string().min(1),
  wood: z.object({ species: z.string().min(1), localName: z.string().optional() }),
  /** Outer dimensions in centimetres. */
  dimensionsCm: z.object({
    width: z.number().positive(),
    depth: z.number().positive(),
    height: z.number().positive(),
  }),
  finish: z.string().min(1),
  priceEtb: z.number().int().positive(),
  availability: z.enum(['in-stock', 'made-to-order']),
  description: z.string().min(1),
});
export type Product = z.infer<typeof productSchema>;

/** One short story line. `beat` is an id from STORY_LINES in src/story/timeline.ts. */
export const storyLineSchema = z.object({ beat: z.string().min(1), text: z.string().min(1) });

export const copySchema = z.object({
  source: sourceSchema,
  siteTitle: z.string().min(1),
  siteDescription: z.string().min(1),
  demoLabel: z.string().min(1),
  skipStory: z.string().min(1),
  progressLabel: z.string().min(1),
  /** Sound toggle: button label and its two states. */
  sound: z.object({ label: z.string().min(1), on: z.string().min(1), off: z.string().min(1) }),
  storyLines: z.array(storyLineSchema).min(1),
  /** Shown once over the exploded table: it can be orbited by drag. */
  orbitHint: z.string().min(1),
  /** The showroom walk's room overlay: the link to each branch's page and a name per theme. */
  showroom: z.object({
    visit: z.string().min(1),
    themes: z.record(roomThemeSchema, z.string().min(1)),
    /** "Room 2 of 4": {n} and {total} are filled in. */
    count: z.string().min(1),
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
  }),
});
export type Copy = z.infer<typeof copySchema>;
