import { branches } from '@/content/branches';
import { copy } from '@/content/copy';
import { products } from '@/content/products';
import { PieceButtons } from './PieceButtons';

/**
 * The showroom walk's overlay: one panel per room (one room per branch, in branches.ts order)
 * with the branch name, its area and hours, and a link to its page. The scroll engine slides the
 * strip sideways with the camera's walk, fades each panel in at its room and makes the others
 * inert. Real HTML, so the branches are also there for search engines and screen readers.
 */
export function RoomOverlay() {
  const total = branches.length;
  return (
    <section className="rooms" data-rooms aria-label="Showrooms">
      <div className="rooms__strip" data-rooms-strip>
        {branches.map((b, i) => {
          const hours = b.hours[0];
          return (
            <article key={b.slug} className="room-panel" data-room-panel={i}>
              <p className="room-panel__meta">
                {copy.showroom.count
                  .replace('{n}', String(i + 1))
                  .replace('{total}', String(total))}
                {' · '}
                {copy.showroom.themes[b.theme]}
              </p>
              <h2 className="room-panel__name">{b.name}</h2>
              <p className="room-panel__area">
                {b.area}
                {hours && ` · ${hours.days} ${hours.open}–${hours.close}`}
              </p>
              <a className="room-panel__link" href={`/showrooms/${b.slug}`}>
                {copy.showroom.visit}
              </a>
              <PieceButtons
                pieces={products
                  .filter((p) => p.branch === b.slug)
                  .map((p) => ({ slug: p.slug, name: p.name }))}
                label={copy.inspect.pieces}
                open={copy.inspect.open}
              />
            </article>
          );
        })}
      </div>
    </section>
  );
}
