/**
 * Where Maika's processed photos live and how they are named (shared by the build script,
 * scripts/build-piece-images.ts, and the page component, src/ui/PieceImage.tsx).
 */

/** URL of the processed photos (public/images/maika). */
export const IMAGE_URL = '/images/maika';

export type ImageFormat = 'avif' | 'webp';
/** Formats in <picture> order: the first a browser supports wins. */
export const FORMATS: ImageFormat[] = ['avif', 'webp'];

/** One frame's entry in the generated manifest. */
export interface ImageEntry {
  /** Size of the source actually used (the HD copy when there is one). */
  width: number;
  height: number;
  /** True when the HD copy was used. */
  hd: boolean;
  /** Output widths, ascending. */
  widths: number[];
  /** Inline blur placeholder (data:image/webp;base64,...). */
  blur: string;
  /** Average colour (#rrggbb): the box colour before even the placeholder paints. */
  color: string;
  /** Source fingerprint (size + mtime) so unchanged frames are skipped on the next run. */
  stamp: string;
}

/** File stem of a source key: "maika/05-ottoman.png" -> "05-ottoman". */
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

/** `srcset` for one format: "/images/maika/x-360.avif 360w, /images/maika/x-720.avif 720w". */
export function srcSet(stem: string, widths: readonly number[], format: ImageFormat): string {
  return widths.map((w) => `${IMAGE_URL}/${outputName(stem, w, format)} ${w}w`).join(', ');
}
