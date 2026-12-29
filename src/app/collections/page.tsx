import Link from 'next/link';
import { Suspense, type CSSProperties } from 'react';
import { copy } from '@/content/copy';
import { Contact } from '@/ui/Contact';
import { DemoLabel } from '@/ui/DemoLabel';
import { Tibeb } from '@/ui/Tibeb';
import { MaikaLogo } from '@/ui/MaikaLogo';
import { PieceImage } from '@/ui/PieceImage';
import { Gallery } from '@/ui/pieces/Gallery';
import { RoomChips } from '@/ui/pieces/RoomChips';
import { SaveButton } from '@/ui/pieces/SaveButton';
import { SiteHeader } from '@/ui/pieces/SiteHeader';
import {
  askHref,
  CLOSING_IMAGE,
  COLLECTIONS,
  COLLECTIONS_HREF,
  CREDITS,
  GALLERY,
  HERO_IMAGE,
  PROCESS_IMAGES,
  type CollectionView,
} from '@/ui/pieces/data';
import { stemOf } from '@/content/images';
import { slotSizes, type Slot } from '@/ui/pieces/layouts';

/** Chapters drawn on charcoal instead of paper (a change of light mid-portfolio). */
const DARK_CHAPTERS = new Set(['office']);

/** A slot's placement as CSS custom properties (read by .plate in pieces.css). */
function slotStyle(s: Slot): CSSProperties {
  return {
    '--col': s.col,
    '--span': s.span,
    '--row': s.row,
    '--rows': s.rows ?? 1,
    '--aspect': s.aspect,
    '--shift': `${s.shift ?? 0}rem`,
    '--m': s.m,
    '--m-aspect': s.mAspect,
    '--align': s.end ? 'end' : 'start',
  } as CSSProperties;
}

function Chapter({ c, index }: { c: CollectionView; index: number }) {
  const t = copy.pieces;
  const { aside } = c.layout;
  return (
    <section
      id={c.id}
      className="chapter"
      data-tone={DARK_CHAPTERS.has(c.category) ? 'dark' : index % 2 ? 'warm' : 'light'}
      aria-labelledby={`${c.id}-title`}
    >
      <header className="chapter__head">
        <span className="chapter__number" aria-hidden="true">
          {c.number}
          <span className="chapter__geez" lang="am">
            {c.ethiopicNumber}
          </span>
        </span>
        <h2 id={`${c.id}-title`} className="chapter__title">
          {c.label}
        </h2>
        <p className="chapter__am" lang="am">
          {c.amharic}
        </p>
        <p className="chapter__line">{c.line}</p>
      </header>
      <div className="chapter__grid">
        <div
          className="chapter__aside"
          style={{ '--col': aside.col, '--span': aside.span, '--row': aside.row } as CSSProperties}
        >
          <h3 className="chapter__label">{t.makesLabel}</h3>
          <ul className="chapter__makes">
            {c.makes.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
          <Link className="chapter__ask" href={askHref(c.category)} scroll={false}>
            {t.askAbout.replace('{name}', c.label.toLowerCase())}
          </Link>
        </div>
        {c.photos.map((p, k) => {
          const slot = c.layout.slots[k]!;
          return (
            <figure key={p.src} className="plate" style={slotStyle(slot)}>
              {/* Opens the photo viewer (src/ui/pieces/Gallery.tsx listens for data-open). */}
              <button
                type="button"
                className="plate__open"
                data-open={stemOf(p.src)}
                aria-label={t.gallery.open.replace('{name}', p.alt)}
              >
                <PieceImage
                  image={p}
                  sizes={slotSizes(slot)}
                  aspect="fill"
                  priority={index === 0 && k === 0}
                />
              </button>
              <SaveButton
                id={stemOf(p.src)}
                name={p.alt}
                text={t.shortlist}
                className="plate__save"
              />
            </figure>
          );
        })}
      </div>
    </section>
  );
}

/**
 * /collections: Maika's work as a portfolio that stands on its own. A split hero (the client's own
 * tagline), a statement and numbered index of the six collections, then one chapter per
 * collection: number, title, line, what Maika makes, an "Ask about" link to the form, and a
 * bespoke editorial grid of photos (src/ui/pieces/layouts.ts). Then a closing invitation, the
 * "How we make it" strip back to the story, the contact form and the photo credits.
 *
 * The photos are illustrative stock (src/content/collections.ts), never shown as a named Maika
 * piece; the page says so in the hero, the closing band and the footer. Server-rendered; the only
 * client code is the collection chips, the form, the save hearts and the photo viewer with
 * the shortlist tray (src/ui/pieces/Gallery.tsx).
 */
export default function PiecesPage() {
  const t = copy.pieces;
  return (
    <>
      <SiteHeader current="pieces" />
      <main>
        <section className="pieces-hero" aria-labelledby="pieces-title">
          <div className="pieces-hero__text">
            <p className="pieces-hero__eyebrow">{t.eyebrow}</p>
            <h1 id="pieces-title" className="pieces-hero__line">
              {t.heroLine}
            </h1>
            <p className="pieces-hero__sub">{t.heroSub}</p>
            <a className="pieces-hero__cue" href="#collections">
              {t.scrollCue}
            </a>
          </div>
          <figure className="pieces-hero__photo">
            <PieceImage
              image={HERO_IMAGE}
              sizes="(min-width: 900px) 50vw, 100vw"
              aspect="fill"
              priority
            />
            <figcaption className="pieces-hero__note">{t.illustrative}</figcaption>
          </figure>
        </section>

        <Tibeb size="band" woven className="pieces-tibeb" />

        <section id="collections" className="pieces-intro" aria-labelledby="index-title">
          <p className="pieces-intro__statement">{t.intro}</p>
          <div className="pieces-index">
            <h2 id="index-title" className="pieces-index__label">
              {t.indexLabel}
            </h2>
            <ol>
              {COLLECTIONS.map((c) => (
                <li key={c.id}>
                  <a href={`#${c.id}`}>
                    <span className="pieces-index__number">{c.number}</span>
                    <span className="pieces-index__name">
                      {c.label}{' '}
                      <span className="pieces-index__am" lang="am">
                        {c.amharic}
                      </span>
                    </span>
                    <span className="pieces-index__line">{c.line}</span>
                  </a>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* The chips stick only while the chapters are on screen (they live inside them). */}
        <div className="chapters">
          <RoomChips
            label={t.filterLabel}
            all={t.all}
            allId="collections"
            rooms={COLLECTIONS.map((c) => ({ id: c.id, label: c.label, number: c.number }))}
          />
          {COLLECTIONS.map((c, i) => (
            <Chapter key={c.id} c={c} index={i} />
          ))}
        </div>

        <section className="pieces-closing" aria-labelledby="closing-title">
          <PieceImage
            image={CLOSING_IMAGE}
            sizes="100vw"
            aspect="fill"
            className="pieces-closing__photo"
          />
          <div className="pieces-closing__card">
            <Tibeb className="pieces-closing__tibeb" />
            <MaikaLogo className="pieces-closing__logo" />
            <h2 id="closing-title" className="pieces-closing__line">
              {t.closing.line}
            </h2>
            <p>{t.closing.text}</p>
            <a className="button" href="#contact">
              {t.closing.cta}
            </a>
            <p className="pieces-closing__note">{t.illustrative}</p>
          </div>
        </section>

        <section className="process-strip" aria-labelledby="process-title">
          <h2 id="process-title">{t.process.heading}</h2>
          <ol>
            {t.process.steps.map((s, i) => (
              <li key={s.title}>
                <PieceImage
                  image={PROCESS_IMAGES[i]!}
                  sizes="(min-width: 900px) 30vw, 90vw"
                  aspect="4 / 3"
                />
                <span className="process-strip__number" aria-hidden="true">
                  {String(i + 1).padStart(2, '0')}
                </span>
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
      <Suspense>
        <Gallery photos={GALLERY} text={t} baseHref={COLLECTIONS_HREF} />
      </Suspense>
      <footer className="pieces-footer">
        <MaikaLogo variant="mono" className="pieces-footer__logo" />
        <div className="pieces-footer__credits">
          <h2>{t.credits.heading}</h2>
          <p>{t.illustrative}</p>
          <ul>
            {CREDITS.map((c) => (
              <li key={c.author}>
                <a href={c.pages[0]} rel="noopener noreferrer" target="_blank">
                  {t.credits.line.replace('{author}', c.author)}
                </a>
                {c.pages.length > 1 && (
                  <span>
                    {c.pages.slice(1).map((page, k) => (
                      <a
                        key={page}
                        href={page}
                        rel="noopener noreferrer"
                        target="_blank"
                        aria-label={`${c.author}, ${k + 2}`}
                      >
                        {k + 2}
                      </a>
                    ))}
                  </span>
                )}
              </li>
            ))}
          </ul>
          <p>{t.credits.licence}</p>
          <p>{copy.amharic.pattern}</p>
        </div>
      </footer>
      <DemoLabel />
    </>
  );
}
