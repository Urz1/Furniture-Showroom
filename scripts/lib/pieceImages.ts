/**
 * Pure logic and settings for scripts/build-piece-images.ts (unit-tested in pieceImages.test.ts):
 * which widths to make from a source. Naming is shared with the page: src/content/images.ts.
 */

/** Settings for the pieces-page photo pipeline. */
export const PIECE_IMAGES = {
  /** Sources (git LFS), named as in src/content/collections.ts: "stock/<name>.jpg". */
  sourceRoot: 'assets-src',
  /** Credits for the stock photos (author, page, licence), shown on the page. */
  stockManifest: 'assets-src/stock/stock.json',
  /** Output folder under public/, and its URL (src/content/images.ts IMAGE_URL). */
  outDir: 'public/images/pieces',
  /** Generated manifest the page imports (sizes, widths, blur placeholder, credit per photo). */
  manifest: 'src/content/generated/pieceImages.json',
  /**
   * Output widths in px. Slots run from ~40vw cards to the full-bleed hero, at 1x and 2x on
   * phones and desktops (a 1440 px screen at 2x wants 2400). Never upscaled: widths above the
   * source are dropped, and the source width is added when it falls between two steps.
   */
  widths: [480, 800, 1200, 1600, 2400],
  /** Encoder quality per format (0-100). AVIF first in <picture>, WebP for the rest. */
  quality: { avif: 50, webp: 72 },
  /** AVIF encoder effort (0-9): higher is smaller and slower. */
  avifEffort: 5,
  /** Blur placeholder: a tiny WebP inlined as a data URL, shown until the photo arrives. */
  blur: { width: 16, quality: 50 },
  /** Largest allowed file for one output (KB): keeps the full-bleed 2400 px files honest. */
  maxFileKB: 560,
  /** Sources used outside the collections: stills of our own story (e2e/stills.spec.ts) for the
   *  "How we make it" strip. */
  extra: ['stills/forest.png', 'stills/workshop.png', 'stills/table.png'],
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
