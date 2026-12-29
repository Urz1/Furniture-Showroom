import Link from 'next/link';
import { IMAGE_URL, outputName, stemOf } from '@/content/images';
import { COLLECTIONS, COLLECTIONS_HREF } from '@/ui/pieces/data';

/** How many collection covers turn in the link's thumbnail (globals.css times the cross-fade). */
const THUMBS = 3;
/** Smallest processed width (public/images/pieces): a few KB each, for a 22 px circle. */
const THUMB_WIDTH = 480;

/**
 * The story header's way to the collections: a filled pill, not a bare word, with a small round
 * photo that slowly turns through the collections' covers, so it reads as "there is furniture
 * to see here" (a plain "Pieces" link went unclicked). Server-rendered, CSS only; the photos stay
 * still under reduced motion.
 */
export function CollectionsLink({ label }: { label: string }) {
  const covers = COLLECTIONS.slice(0, THUMBS).map((c) => c.photos[0]!);
  return (
    <Link className="header-link collections-link" href={COLLECTIONS_HREF} prefetch={false}>
      <span className="collections-link__thumbs" aria-hidden="true">
        {covers.map((p) => (
          // eslint-disable-next-line @next/next/no-img-element -- a tiny processed photo, no optimiser needed
          <img
            key={p.src}
            src={`${IMAGE_URL}/${outputName(stemOf(p.src), THUMB_WIDTH, 'webp')}`}
            alt=""
            width={22}
            height={22}
            decoding="async"
            // Lazy: React then sends no preload hint for them, which a prefetch of the story
            // page would carry to other pages unused (a console warning). In view at once anyway.
            loading="lazy"
          />
        ))}
      </span>
      <span>{label}</span>
      <span className="collections-link__arrow" aria-hidden="true">
        →
      </span>
    </Link>
  );
}
