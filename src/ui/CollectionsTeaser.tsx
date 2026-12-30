import Link from 'next/link';
import { copy } from '@/content/copy';
import { PieceImage } from './PieceImage';
import { COLLECTIONS, COLLECTIONS_HREF } from './pieces/data';

/**
 * After the story, before the contact form: the six collections as a row of covers (a swipe
 * rail on phones), each opening its chapter on /collections, and one clear button. The story
 * ends on the city map; this is where a visitor who walked it all is shown the furniture.
 * Server-rendered; the photos load lazily as the band nears.
 */
export function CollectionsTeaser() {
  const t = copy.teaser;
  return (
    <section className="teaser" aria-labelledby="teaser-title">
      <div className="teaser__head">
        <p className="teaser__eyebrow">{t.eyebrow}</p>
        <h2 id="teaser-title" className="teaser__heading">
          {t.heading}
        </h2>
        <p className="teaser__text">{t.text}</p>
      </div>
      <ol className="teaser__rail">
        {COLLECTIONS.map((c) => (
          <li key={c.id}>
            <Link href={`${COLLECTIONS_HREF}#${c.id}`} prefetch={false}>
              <span className="teaser__photo">
                <PieceImage
                  image={c.photos[0]!}
                  sizes="(min-width: 900px) 16vw, 62vw"
                  aspect="3 / 4"
                />
              </span>
              <span className="teaser__number">{c.number}</span>
              <span className="teaser__name">{c.label}</span>
            </Link>
          </li>
        ))}
      </ol>
      <Link className="teaser__cta" href={COLLECTIONS_HREF} prefetch={false}>
        {t.cta}
        <span aria-hidden="true">→</span>
      </Link>
    </section>
  );
}
