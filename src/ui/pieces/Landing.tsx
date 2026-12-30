/**
 * The landing sections of /collections, around the collection chapters: the hero reel, the
 * facts band and the marquee, the visual collections index, materials, services and the ways
 * to begin, the showrooms and the footer. Server-rendered; only the reel turns on the client.
 * Every fact comes from src/content (brand.ts, branches.ts); every photo is illustrative and the
 * page says so.
 */
import Link from 'next/link';
import type { CSSProperties } from 'react';
import { brand } from '@/content/brand';
import { branchName, branches } from '@/content/branches';
import { materials } from '@/content/collections';
import { copy } from '@/content/copy';
import { known } from '@/content/fill';
import type { Category } from '@/content/schemas';
import { directionsUrl } from '@/scenes/city/project';
import { MaikaLogo } from '@/ui/MaikaLogo';
import { PieceImage } from '@/ui/PieceImage';
import { Tibeb } from '@/ui/Tibeb';
import { CONTACT_INTENTS, LANDING, type ContactIntent } from './config';
import { COLLECTIONS, COLLECTIONS_HREF, roomId, type CollectionView } from './data';
import { INTENT_PARAM } from './gallery';
import { Reel } from './Reel';

const t = copy.pieces;
const l = t.landing;

/** Section ids (the header's anchors). */
export const SECTION = {
  collections: 'collections',
  materials: 'materials',
  services: 'services',
  showrooms: 'showrooms',
  contact: 'contact',
} as const;

/** Link that opens the contact form on one of its tabs. */
const intentHref = (i: ContactIntent) => `${COLLECTIONS_HREF}?${INTENT_PARAM}=${i}#contact`;

/** The menu: anchors on this page, then the story. Desktop shows a row; phones a fold-out. */
export function SiteHeader() {
  const n = copy.nav;
  const links = (
    <ul className="site-nav">
      {(['collections', 'materials', 'services', 'showrooms', 'contact'] as const).map((k) => (
        <li key={k}>
          <a href={`#${SECTION[k]}`}>{l.nav[k]}</a>
        </li>
      ))}
      <li>
        <Link className="site-nav__story" href="/">
          {n.story}
        </Link>
      </li>
    </ul>
  );
  return (
    <header className="site-header">
      <Link href="/" aria-label={n.story}>
        <MaikaLogo variant="mono" className="wordmark" />
      </Link>
      <nav className="site-header__wide" aria-label={n.label}>
        {links}
      </nav>
      <details className="site-menu">
        <summary>{l.nav.menu}</summary>
        <nav aria-label={n.label}>{links}</nav>
      </details>
    </header>
  );
}

/** Full-bleed hero: the six collections' lead photos turning, the tagline over them. */
export function Hero() {
  const slides = COLLECTIONS.map((c) => ({ href: `#${c.id}`, number: c.number, label: c.label }));
  return (
    <section className="hero" aria-labelledby="pieces-title">
      <Reel slides={slides} label={l.reelLabel}>
        {COLLECTIONS.map((c, i) => (
          <PieceImage
            key={c.id}
            image={c.photos[0]!}
            sizes="100vw"
            aspect="fill"
            priority={i === 0}
          />
        ))}
      </Reel>
      <div className="hero__text">
        <p className="hero__eyebrow">{t.eyebrow}</p>
        <h1 id="pieces-title" className="hero__line">
          {t.heroLine}
        </h1>
        <p className="hero__sub">{t.heroSub}</p>
        <div className="hero__actions">
          <a className="button" href={`#${SECTION.collections}`}>
            {l.heroCta}
          </a>
          <Link className="button button--ghost" href={intentHref('visit')} scroll={false}>
            {l.heroVisit}
          </Link>
        </div>
      </div>
      <p className="hero__note">{t.illustrative}</p>
    </section>
  );
}

/** Three facts in large numerals: the founding year, the collections, the showrooms. */
export function Facts() {
  const f = l.facts;
  const items = [
    brand.founded && { big: String(brand.founded), small: f.since, text: f.sinceText },
    {
      big: String(COLLECTIONS.length),
      small: f.collections.replace('{n} ', ''),
      text: f.collectionsText,
    },
    {
      big: String(branches.length),
      small: f.showrooms.replace('{n} ', ''),
      text: f.showroomsText,
    },
  ].filter((x): x is { big: string; small: string; text: string } => !!x);
  return (
    <section className="facts" aria-label={f.label}>
      <ul>
        {items.map((x) => (
          <li key={x.small}>
            <span className="facts__small">{x.small}</span>
            <span className="facts__big">{x.big}</span>
            <span className="facts__text">{x.text}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The collection names, English and Amharic, drifting by (still under reduced motion). */
export function Marquee() {
  const row = COLLECTIONS.map((c) => (
    <span key={c.id} className="marquee__item">
      {c.label}
      <span lang="am">{c.amharic}</span>
    </span>
  ));
  return (
    <div className="marquee" aria-hidden="true">
      <div className="marquee__track">
        {row}
        {row}
      </div>
    </div>
  );
}

/** The index as a visual list: a thumbnail on phones, the cover beside the list on desktop. */
export function CollectionIndex() {
  return (
    <section id={SECTION.collections} className="cindex" aria-labelledby="index-title">
      <div className="cindex__head">
        <h2 id="index-title" className="eyebrow">
          {t.indexLabel}
        </h2>
        <p className="cindex__statement">{t.intro}</p>
      </div>
      <ol className="cindex__list">
        {COLLECTIONS.map((c) => (
          <li key={c.id}>
            <a href={`#${c.id}`}>
              <span className="cindex__thumb">
                <PieceImage
                  image={c.photos[0]!}
                  sizes="(min-width: 900px) 34vw, 5.5rem"
                  aspect="fill"
                />
              </span>
              <span className="cindex__number">{c.number}</span>
              <span className="cindex__name">
                {c.label}
                <span className="cindex__am" lang="am">
                  {c.amharic}
                </span>
              </span>
              <span className="cindex__line">{c.line}</span>
            </a>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Materials: a close crop of each, its name and a line. */
export function Materials() {
  const m = l.materials;
  return (
    <section id={SECTION.materials} className="materials" aria-labelledby="materials-title">
      <div className="materials__head">
        <p className="eyebrow">{m.eyebrow}</p>
        <h2 id="materials-title" className="section-title">
          {m.heading}
        </h2>
        <p className="section-text">{m.text}</p>
      </div>
      <ul className="materials__grid">
        {materials.map((x) => (
          <li key={x.name} className="material">
            <span
              className="material__swatch"
              style={
                {
                  '--zoom': x.zoom,
                  '--ox': `${x.at.x * 100}%`,
                  '--oy': `${x.at.y * 100}%`,
                } as CSSProperties
              }
            >
              <PieceImage
                image={{ src: x.photo, alt: `${x.name}: ${x.note}`, focal: x.at }}
                sizes={`${Math.round(LANDING.swatchPx * x.zoom)}px`}
                aspect="1 / 1"
              />
            </span>
            <h3 className="material__name">{x.name}</h3>
            <p className="material__note">{x.note}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Which collection each service card opens (copy.pieces.landing.services.items order). */
const SERVICE_COLLECTIONS: Category[] = ['living', 'kitchens', 'office'];
const collectionOf = (c: Category): CollectionView => COLLECTIONS.find((x) => x.category === c)!;

/** Furniture & interior design: three kinds of work, then three ways to begin. */
export function Services() {
  const s = l.services;
  const intents = copy.contact.intents;
  return (
    <section id={SECTION.services} className="services" aria-labelledby="services-title">
      <div className="services__head">
        <p className="eyebrow">{s.eyebrow}</p>
        <h2 id="services-title" className="section-title">
          {s.heading}
        </h2>
      </div>
      <ol className="services__grid">
        {s.items.map((item, i) => {
          const c = collectionOf(SERVICE_COLLECTIONS[i]!);
          // The card shows the chapter's second photo: the lead is already in the hero reel.
          const photo = c.photos[1] ?? c.photos[0]!;
          return (
            <li key={item.title} className="service">
              <a href={`#${roomId(c.category)}`}>
                <span className="service__photo">
                  <PieceImage image={photo} sizes={LANDING.serviceSizes} aspect="4 / 5" />
                </span>
                <span className="service__number">{String(i + 1).padStart(2, '0')}</span>
                <h3 className="service__title">{item.title}</h3>
                <p className="service__text">{item.text}</p>
                <span className="service__link">{item.link}</span>
              </a>
            </li>
          );
        })}
      </ol>
      <div className="start">
        <h3 className="start__heading">{l.start.heading}</h3>
        <ol className="start__list">
          {CONTACT_INTENTS.map((i, k) => (
            <li key={i}>
              <Link href={intentHref(i)} scroll={false}>
                <span className="start__number">{String(k + 1).padStart(2, '0')}</span>
                <span className="start__title">{intents[i]}</span>
                <span className="start__text">{l.start.texts[i]}</span>
              </Link>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/** Every showroom: its name, its area where known, directions and "Book a visit". */
export function Showrooms() {
  const s = l.showrooms;
  return (
    <section id={SECTION.showrooms} className="showrooms" aria-labelledby="showrooms-title">
      <Tibeb size="band" woven className="showrooms__tibeb" />
      <div className="showrooms__inner">
        <div className="showrooms__head">
          <p className="eyebrow">{s.eyebrow}</p>
          <h2 id="showrooms-title" className="section-title">
            {s.heading}
          </h2>
          <p className="section-text">{s.text}</p>
        </div>
        <ol className="showrooms__list">
          {branches.map((b, i) => {
            const at = known(b.coordinates);
            const area = known(b.area);
            return (
              <li key={b.slug} className="showroom">
                <span className="showroom__number">{String(i + 1).padStart(2, '0')}</span>
                <h3 className="showroom__name">{branchName(b)}</h3>
                {area && <p className="showroom__area">{area}</p>}
                <div className="showroom__actions">
                  {at && (
                    <a href={directionsUrl(at)} target="_blank" rel="noopener noreferrer">
                      {s.directions}
                    </a>
                  )}
                  <Link href={intentHref('visit')} scroll={false}>
                    {s.visit}
                  </Link>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}

/** The footer: the wordmark, where to go next, and the notes the page owes its visitors. */
export function SiteFooter() {
  const f = l.footer;
  return (
    <footer className="pieces-footer">
      <div className="pieces-footer__brand">
        <MaikaLogo variant="mono" className="pieces-footer__logo" />
        <p className="pieces-footer__tagline">{brand.tagline}</p>
      </div>
      <nav className="pieces-footer__nav" aria-label={f.explore}>
        <h2>{f.explore}</h2>
        <ul>
          {COLLECTIONS.map((c) => (
            <li key={c.id}>
              <a href={`#${c.id}`}>{c.label}</a>
            </li>
          ))}
        </ul>
      </nav>
      <nav className="pieces-footer__nav" aria-label={f.visit}>
        <h2>{f.visit}</h2>
        <ul>
          <li>
            <a href={`#${SECTION.showrooms}`}>{l.nav.showrooms}</a>
          </li>
          <li>
            <Link href={intentHref('visit')} scroll={false}>
              {l.heroVisit}
            </Link>
          </li>
          <li>
            <a href={`#${SECTION.contact}`}>{l.nav.contact}</a>
          </li>
          <li>
            <Link href="/">{f.story}</Link>
          </li>
        </ul>
      </nav>
      <div className="pieces-footer__notes">
        <p>{t.illustrative}</p>
        <p>{copy.amharic.pattern}</p>
        <a className="pieces-footer__top" href="#top">
          {f.top}
        </a>
      </div>
    </footer>
  );
}
