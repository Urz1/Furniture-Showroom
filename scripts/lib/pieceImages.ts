/**
 * Pure logic for scripts/build-piece-images.ts (unit-tested in pieceImages.test.ts): which source
 * to read for a frame and which widths to make from it. Naming is shared with the page:
 * src/content/images.ts.
 */

/** Settings for the Maika photo pipeline. */
export const PIECE_IMAGES = {
  /** Source frames (git LFS), named as in products.ts `images[].src` ("maika/<file>.png"). */
  sourceRoot: 'assets-src',
  /** Higher-resolution copies with the same file name; used instead of the frame when present. */
  hdDir: 'assets-src/maika/hd',
  /** Output folder under public/, and its URL. */
  outDir: 'public/images/maika',
  /** Generated manifest the page imports (sizes, widths, blur placeholder per frame). */
  manifest: 'src/content/generated/maikaImages.json',
  /**
   * Output widths in px. A phone card is ~180-360 CSS px wide and the detail view up to ~720, so
   * these cover 1x and 2x of both. Never upscaled: widths above the source are dropped, and the
   * source width is added when it falls between two steps.
   */
  widths: [360, 720, 1080, 1440],
  /** Encoder quality per format (0-100). AVIF first in <picture>, WebP for the rest. */
  quality: { avif: 52, webp: 74 },
  /** AVIF encoder effort (0-9): higher is smaller and slower. */
  avifEffort: 5,
  /** Blur placeholder: a tiny WebP inlined as a data URL, shown until the photo arrives. */
  blur: { width: 16, quality: 50 },
  /** An HD copy is used only if its aspect ratio matches the frame within this share (a copy
   *  cropped differently might still show a caption the frame had cut off). */
  aspectTolerance: 0.01,
  /** Largest allowed file for one output (KB): keeps the widest AVIF/WebP honest. */
  maxFileKB: 320,
  /**
   * Frames used outside products (hero and room backdrops on the pieces page). Wide showroom views,
   * never listed as pieces. Never cropped: Maika's logo sits in the top-right corner of each.
   */
  extra: [
    'maika/48-maika-sign-full-showroom-hero.png',
    'maika/22-maika-sign-showroom-entrance-hero.png',
    'maika/76-night-showroom-ring-chandelier-hero.png',
    'maika/56-night-showroom-led-ceiling-ivory-sofas.png',
    'maika/65-daylight-showroom-sunburst-chandelier.png',
    'maika/27-window-lounge-sofas-ceiling-lights.png',
    'maika/04-showroom-cream-sofa-set.png',
    'maika/11-showroom-blush-sofa-lit-ceiling.png',
    'maika/20-black-marble-coffee-table-lounge.png',
    'maika/21-showroom-aisle-cushion-shelves.png',
    // Stills of our own story (e2e/stills.spec.ts) for the "How we make it" strip.
    'stills/forest.png',
    'stills/workshop.png',
    'stills/table.png',
  ],
} as const;

/** Widths to make from a source `sourceWidth` px wide. */
export function widthsFor(
  sourceWidth: number,
  steps: readonly number[] = PIECE_IMAGES.widths,
): number[] {
  const out = steps.filter((w) => w <= sourceWidth);
  if (sourceWidth < steps.at(-1)! && !out.includes(sourceWidth)) out.push(sourceWidth);
  return out.sort((a, b) => a - b);
}

/** Whether an HD copy may replace the frame: same aspect ratio (so the same crop) and larger. */
export function hdUsable(
  frame: { width: number; height: number },
  hd: { width: number; height: number },
  tolerance: number = PIECE_IMAGES.aspectTolerance,
): boolean {
  const a = frame.width / frame.height;
  const b = hd.width / hd.height;
  return Math.abs(a - b) / a <= tolerance && hd.width > frame.width;
}
