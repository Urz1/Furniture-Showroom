import Link from 'next/link';
import { copy } from '@/content/copy';
import { PieceImage } from '@/ui/PieceImage';
import { Gallery } from './Gallery';
import type { PieceView } from './data';

/**
 * A piece's detail: its photo gallery, name, category, the facts that are known, the price (or
 * "Ask for price") and "Ask about this piece", which opens the contact form with the piece named.
 * Shared by the overlay on /pieces and the piece's own page (/pieces/[slug]).
 */
export function PieceDetail({
  piece,
  headingLevel,
}: {
  piece: PieceView;
  /** h1 on the piece's own page, h2 in the overlay over /pieces. */
  headingLevel: 1 | 2;
}) {
  const t = copy.pieces;
  const H = headingLevel === 1 ? 'h1' : 'h2';
  return (
    <article className="piece-detail" aria-labelledby={`piece-${piece.slug}`}>
      <Gallery label={piece.name} prev={t.prevPhoto} next={t.nextPhoto} photoOf={t.photoOf}>
        {piece.images.map((img, i) => (
          <PieceImage
            key={img.src}
            image={img}
            sizes="(min-width: 900px) 50vw, 100vw"
            priority={i === 0}
          />
        ))}
      </Gallery>
      <div className="piece-detail__info">
        <p className="piece-detail__category">{piece.categoryLabel}</p>
        <H id={`piece-${piece.slug}`} className="piece-detail__name">
          {piece.name}
        </H>
        {piece.facts.length > 0 && (
          <dl className="piece-detail__facts">
            {piece.facts.map((f) => (
              <div key={f.label}>
                <dt>{f.label}</dt>
                <dd>{f.value}</dd>
              </div>
            ))}
          </dl>
        )}
        <p className="piece-detail__price">{piece.price}</p>
        <Link className="button" href={`/pieces?ask=${piece.slug}#contact`}>
          {copy.inspect.ask}
        </Link>
      </div>
    </article>
  );
}
