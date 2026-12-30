import Link from 'next/link';
import { Suspense, type CSSProperties } from 'react';
import { copy } from '@/content/copy';
import { Contact } from '@/ui/Contact';
import { DemoLabel } from '@/ui/DemoLabel';
import { Tibeb } from '@/ui/Tibeb';
import { MaikaLogo } from '@/ui/MaikaLogo';
import { imageEntry, PieceImage } from '@/ui/PieceImage';
import { Gallery } from '@/ui/pieces/Gallery';
import {
  CollectionIndex,
  Facts,
  Hero,
  Marquee,
  Materials,
  Services,
  Showrooms,
  SiteFooter,
  SiteHeader,
} from '@/ui/pieces/Landing';
import { RoomChips } from '@/ui/pieces/RoomChips';
import { SaveButton } from '@/ui/pieces/SaveButton';
import { Spots, type PlateSpot } from '@/ui/pieces/Spots';
import {
  askHref,
  CLOSING_IMAGE,
  COLLECTIONS,
  COLLECTIONS_HREF,
  GALLERY,
  PROCESS_IMAGES,
  type CollectionView,
} from '@/ui/pieces/data';
import { stemOf } from '@/content/images';
import type { CollectionPhoto } from '@/content/collections';
import { slotSizes, type Slot } from '@/ui/pieces/layouts';
import { coverPoint, parseAspect } from '@/ui/pieces/spots';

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

/** A photo's spots placed in its slot's crop, on desktop and on phones. */
function plateSpots(p: CollectionPhoto, slot: Slot): PlateSpot[] {
  if (!p.spots) return [];
  const e = imageEntry(p.src);
  const photo = e.width / e.height;
  return p.spots.map((s) => ({
    title: s.title,
    note: s.note,
    desktop: coverPoint(s, photo, parseAspect(slot.aspect), p.focal),
    phone: coverPoint(s, photo, parseAspect(slot.mAspect), p.focal),
  }));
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
          const spots = plateSpots(p, slot);
          return (
            <figure
              key={p.src}
              className="plate"
              style={slotStyle(slot)}
              data-pair={slot.m === 1 || undefined}
            >
              <div className="plate__frame">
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
                {spots.length > 0 && (
                  <Spots spots={spots} askHref={askHref(c.category)} text={t.landing.spots} />
                )}
                <SaveButton
                  id={stemOf(p.src)}
                  name={p.alt}
                  text={t.shortlist}
                  className="plate__save"
                />
              </div>
              <figcaption className="plate__caption">
                <span className="plate__title">{p.title}</span>
                <span className="plate__note">{p.note}</span>
              </figcaption>
            </figure>
          );
        })}
      </div>
    </section>
  );
}

/**
 * /collections: Maika's work as a landing page that stands on its own, shaped after the sites of
 * the large furniture houses (a campaign hero, collections, materials, services, showrooms):
 * the hero reel of the six collections under the client's own tagline, three facts and the
 * drifting collection names, a visual index, then one chapter per collection (number, title,
 * line, what Maika makes, "Ask about", and an editorial grid of captioned photos, the lead one
 * with dots on its pieces). Then materials, services and the three ways to begin, a closing
 * invitation, the story strip, the showrooms, the contact form and the footer.
 *
 * The photos are illustrative stock (src/content/collections.ts), never shown as a named Maika
 * piece; the page says so in the hero, the closing band and the footer. Server-rendered; the
 * client code is the hero reel, the spots, the chips, the form, the save hearts and the photo
 * viewer with the shortlist tray (src/ui/pieces/Gallery.tsx).
 */
export default function PiecesPage() {
  const t = copy.pieces;
  return (
    <>
      <SiteHeader />
      <main id="top">
        <Hero />
        <Facts />
        <Marquee />
        <CollectionIndex />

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

        <Materials />
        <Services />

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

        <Showrooms />
        <Contact askable />
      </main>
      <Suspense>
        <Gallery photos={GALLERY} text={t} baseHref={COLLECTIONS_HREF} />
      </Suspense>
      <SiteFooter />
      <DemoLabel />
    </>
  );
}
