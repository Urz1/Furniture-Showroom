import type { CSSProperties } from 'react';
import manifest from '@/content/generated/pieceImages.json';
import { FORMATS, IMAGE_URL, outputName, srcSet, stemOf, type ImageEntry } from '@/content/images';

const entries = manifest as Record<string, ImageEntry>;

/** A photo as the page knows it: its source key, alt text and the point to keep in view. */
export interface PagePhoto {
  src: string;
  alt: string;
  focal: { x: number; y: number };
}

/** The processed entry for a source; throws at build time if the pipeline has not run. */
export function imageEntry(src: string): ImageEntry {
  const e = entries[stemOf(src)];
  if (!e) throw new Error(`No processed image for ${src}: run npm run assets:pieces`);
  return e;
}

/**
 * One photo as a plain <picture>: AVIF then WebP, every width in the srcset so the browser picks
 * 1x or 2x for the slot (`sizes`), the blur placeholder and average colour painted underneath
 * until it arrives, lazy by default. Server-rendered, no JavaScript.
 *
 * By default the photo keeps its own aspect ratio. `aspect` gives the slot another shape (e.g.
 * "4 / 5") and `aspect="fill"` makes it fill its box (a grid cell); both crop around the focal
 * point.
 */
export function PieceImage({
  image,
  sizes,
  priority = false,
  aspect,
  className,
}: {
  image: PagePhoto;
  /** Slot width per breakpoint, e.g. "(min-width: 900px) 30vw, 50vw". */
  sizes: string;
  /** The first visible image (hero): loads eagerly with high priority. */
  priority?: boolean;
  aspect?: string;
  className?: string;
}) {
  const e = imageEntry(image.src);
  const stem = stemOf(image.src);
  const fallback = e.widths[Math.min(1, e.widths.length - 1)]!;
  const fill = aspect === 'fill';
  const style: CSSProperties = {
    aspectRatio: fill ? undefined : (aspect ?? `${e.width} / ${e.height}`),
    width: '100%',
    height: fill ? '100%' : 'auto',
    backgroundColor: e.color,
    backgroundImage: `url(${e.blur})`,
    backgroundSize: 'cover',
    backgroundPosition: `${image.focal.x * 100}% ${image.focal.y * 100}%`,
    objectFit: 'cover',
    objectPosition: `${image.focal.x * 100}% ${image.focal.y * 100}%`,
    display: 'block',
  };
  return (
    <picture className={className}>
      {FORMATS.map((f) => (
        <source key={f} type={`image/${f}`} srcSet={srcSet(stem, e.widths, f)} sizes={sizes} />
      ))}
      <img
        src={`${IMAGE_URL}/${outputName(stem, fallback, 'webp')}`}
        alt={image.alt}
        width={e.width}
        height={e.height}
        loading={priority ? 'eager' : 'lazy'}
        fetchPriority={priority ? 'high' : 'auto'}
        decoding="async"
        style={style}
      />
    </picture>
  );
}
