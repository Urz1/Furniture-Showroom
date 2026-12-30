import { branches } from '@/content/branches';
import { copy } from '@/content/copy';
import { stagingPieces, stagingRooms } from '@/content/staging';
import { PieceButtons } from './PieceButtons';
import { themeHref } from './pieces/data';

/**
 * The showroom walk's overlay: one panel per staged room (staging.ts order) with the room's
 * kind, a link to its collection on /collections, a link to the showroom page and the pieces
 * staged in it. The rooms are story staging,
 * not client facts, so a panel names only the kind of room and of each piece. The scroll engine
 * slides the strip sideways with the camera's walk, fades each panel in at its room and makes
 * the others inert.
 */
export function RoomOverlay() {
  const total = stagingRooms.length;
  const showroom = branches[0];
  return (
    <section className="rooms" data-rooms aria-label="Showroom rooms">
      <div className="rooms__strip" data-rooms-strip>
        {stagingRooms.map((r, i) => (
          <article key={r.slug} className="room-panel" data-room-panel={i}>
            <p className="room-panel__meta">
              {copy.showroom.count.replace('{n}', String(i + 1)).replace('{total}', String(total))}
            </p>
            <h2 className="room-panel__name">{copy.showroom.themes[r.theme]}</h2>
            <a className="room-panel__link room-panel__link--collection" href={themeHref(r.theme)}>
              {copy.showroom.collection}
            </a>
            {showroom && (
              <a className="room-panel__link" href={`/showrooms/${showroom.slug}`}>
                {copy.showroom.visit}
              </a>
            )}
            <PieceButtons
              pieces={stagingPieces
                .filter((p) => p.room === r.slug)
                .map((p) => ({ slug: p.slug, name: p.category.toLowerCase() }))}
              label={copy.inspect.pieces}
              open={copy.inspect.open}
            />
          </article>
        ))}
      </div>
    </section>
  );
}
