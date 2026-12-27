import type { CSSProperties } from 'react';
import manifest from '@/content/generated/maikaImages.json';
import { FORMATS, IMAGE_URL, outputName, srcSet, stemOf, type ImageEntry } from '@/content/images';
import type { ProductImage } from '@/content/schemas';

const entries = manifest as Record<string, ImageEntry>;

/** The processed entry for a source frame; throws at build time if the pipeline has not run. */
export function imageEntry(src: string): ImageEntry {
  const e = entries[stemOf(src)];
  if (!e) throw new Error(`No processed image for ${src}: run npm run assets:pieces`);
  return e;
}

/**
 * One of Maika's photos as a plain <picture>: AVIF then WebP, every width in the srcset so the
 * browser picks 1x or 2x for the slot (`sizes`), the blur placeholder and average colour painted
 * underneath until it arrives, lazy by default. Server-rendered, no JavaScript.
 *
 * The frame is shown whole at its own aspect ratio, so Maika's logo (top-right corner) is never
 * cropped. Where a slot has another shape, `fit="cover"` crops around the image's focal point.
 */
export function PieceImage({
  image,
  sizes,
  priority = false,
  fit = 'contain',
  className,
}: {
  image: Pick<ProductImage, 'src' | 'alt' | 'focal'>;
  /** Slot width per breakpoint, e.g. "(min-width: 900px) 30vw, 50vw". */
  sizes: string;
  /** The first visible image (hero): loads eagerly with high priority. */
  priority?: boolean;
  fit?: 'contain' | 'cover';
  className?: string;
}) {
  const e = imageEntry(image.src);
  const stem = stemOf(image.src);
  const fallback = e.widths[Math.min(1, e.widths.length - 1)]!;
  const style: CSSProperties = {
    aspectRatio: `${e.width} / ${e.height}`,
    backgroundColor: e.color,
    backgroundImage: `url(${e.blur})`,
    backgroundSize: 'cover',
    objectFit: fit,
    objectPosition: `${image.focal.x * 100}% ${image.focal.y * 100}%`,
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
