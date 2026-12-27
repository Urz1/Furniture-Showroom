/**
 * Where the pieces page's processed photos live and how they are named (shared by the build
 * script, scripts/build-piece-images.ts, and the page component, src/ui/PieceImage.tsx).
 */

/** URL of the processed photos (public/images/pieces). */
export const IMAGE_URL = '/images/pieces';

export type ImageFormat = 'avif' | 'webp';
/** Formats in <picture> order: the first a browser supports wins. */
export const FORMATS: ImageFormat[] = ['avif', 'webp'];

/** One photo's entry in the generated manifest. */
export interface ImageEntry {
  /** Size of the source. */
  width: number;
  height: number;
  /** Output widths, ascending. */
  widths: number[];
  /** Inline blur placeholder (data:image/webp;base64,...). */
  blur: string;
  /** Average colour (#rrggbb): the box colour before even the placeholder paints. */
  color: string;
  /** Source fingerprint (size + mtime) so unchanged sources are skipped on the next run. */
  stamp: string;
  /** Stock photos only: who took it, where it is published and under which licence. */
  credit?: { author: string; page: string; licence: string };
}

/** File stem of a source key: "stock/living-1.jpg" -> "living-1". */
export function stemOf(src: string): string {
  return src
    .split('/')
    .at(-1)!
    .replace(/\.[a-z0-9]+$/i, '');
}

/** File name of one output. */
export function outputName(stem: string, width: number, format: ImageFormat): string {
  return `${stem}-${width}.${format}`;
}

/** `srcset` for one format: "/images/pieces/x-480.avif 480w, /images/pieces/x-800.avif 800w". */
export function srcSet(stem: string, widths: readonly number[], format: ImageFormat): string {
  return widths.map((w) => `${IMAGE_URL}/${outputName(stem, w, format)} ${w}w`).join(', ');
}
