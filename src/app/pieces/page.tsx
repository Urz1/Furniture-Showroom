import Link from 'next/link';
import { copy } from '@/content/copy';
import { Contact } from '@/ui/Contact';
import { DemoLabel } from '@/ui/DemoLabel';
import { PieceImage } from '@/ui/PieceImage';
import { RoomChips } from '@/ui/pieces/RoomChips';
import { SiteHeader } from '@/ui/pieces/SiteHeader';
import { HERO_IMAGE, PROCESS_IMAGES, ROOMS } from '@/ui/pieces/data';

/** Card widths per breakpoint (matches the collage columns in pieces.css). */
const CARD_SIZES = '(min-width: 1100px) 24vw, (min-width: 700px) 31vw, 47vw';

/**
 * /pieces: Maika's real pieces. A hero on their showroom sign, a sticky room filter, then one
 * full-screen room per category (a portrait collage of the pieces), the "How we make it" strip
 * back to the story, and the contact form. Every piece opens its detail (an overlay here, a page
 * of its own when opened directly). Server-rendered; the only client code is the chips, the
 * gallery, the overlay and the form.
 */
export default function PiecesPage() {
  const t = copy.pieces;
  return (
    <>
      <SiteHeader current="pieces" />
      <main>
        <section className="pieces-hero" aria-labelledby="pieces-title">
          <div className="pieces-hero__text">
            <h1 id="pieces-title" className="pieces-hero__line">
              {t.heroLine}
            </h1>
            <p className="pieces-hero__sub">{t.heroSub}</p>
            <Link className="pieces-hero__cue" href="/pieces#rooms">
              {t.scrollCue}
            </Link>
          </div>
          <PieceImage
            image={HERO_IMAGE}
            sizes="(min-width: 900px) 45vw, 100vw"
            priority
            className="pieces-hero__photo"
          />
        </section>

        {/* The chips stick only while the rooms are on screen (they live inside them). */}
        <div id="rooms" className="rooms-list">
          <RoomChips
            label={t.filterLabel}
            all={t.all}
            allId="rooms"
            rooms={ROOMS.map((r) => ({ id: r.id, label: r.label }))}
          />
          {ROOMS.map((room, i) => (
            <section
              key={room.id}
              id={room.id}
              className="piece-room"
              data-tone={i % 2 ? 'warm' : 'light'}
              aria-labelledby={`${room.id}-title`}
            >
              <header className="piece-room__head">
                <h2 id={`${room.id}-title`}>{room.label}</h2>
                <p>{t.count.replace('{n}', String(room.pieces.length))}</p>
              </header>
              <ul className="piece-room__collage">
                {room.pieces.map((p, k) => (
                  <li key={p.slug} className="piece-card">
                    <Link
                      href={`/pieces/${p.slug}`}
                      scroll={false}
                      aria-label={t.open.replace('{name}', p.name)}
                    >
                      <PieceImage
                        image={p.images[0]!}
                        sizes={CARD_SIZES}
                        priority={i === 0 && k < 2}
                      />
                      <span className="piece-card__name" aria-hidden="true">
                        {p.name}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
              <div className="tibeb-rule" aria-hidden="true" />
            </section>
          ))}
        </div>

        <section className="process-strip" aria-labelledby="process-title">
          <h2 id="process-title">{t.process.heading}</h2>
          <ol>
            {t.process.steps.map((s, i) => (
              <li key={s.title}>
                <PieceImage
                  image={PROCESS_IMAGES[i]!}
                  sizes="(min-width: 900px) 30vw, 80vw"
                  fit="cover"
                />
                <h3>{s.title}</h3>
                <p>{s.text}</p>
              </li>
            ))}
          </ol>
          <Link className="button button--ghost" href="/">
            {t.process.link}
          </Link>
        </section>

        <Contact askable />
      </main>
      <DemoLabel />
    </>
  );
}
