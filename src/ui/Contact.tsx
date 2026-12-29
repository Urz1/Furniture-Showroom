import { brand } from '@/content/brand';
import { branchName, branches } from '@/content/branches';
import { known } from '@/content/fill';
import { copy } from '@/content/copy';
import { ethiopianYear, ethiopicNumeral, formatHours } from '@/content/format';
import { CITY } from '@/scenes/city/config';
import { REAL_MAP } from '@/scenes/city/realMap/config';
import { hasGoogleTiles } from '@/scenes/city/tilesKey';
import { directionsUrl } from '@/scenes/city/project';
import { Suspense } from 'react';
import { AskableContactForm, ContactForm } from './ContactForm';
import { Tibeb } from './Tibeb';
import { ASK_TOPICS, GALLERY_THUMBS } from './pieces/data';

/**
 * After the story: how to reach the brand. The form (a stubbed server action until there is an
 * endpoint), email, phone and socials, and every showroom with its hours and directions, as plain
 * HTML (also the no-WebGL and search-engine version of the city map). A fact still to be supplied
 * (a FILL marker) is left out; demo phone and socials are text, never links.
 * It opens on a tibeb band and the Amharic welcome, and closes with the city and the year in
 * the Ethiopian calendar, in Ethiopic numerals (the page's build date).
 * `askable` (the collections page): the form names the collection from "Ask about…" and
 * carries the visitor's shortlist, and the city-map credit is left out (there is no map on
 * that page).
 */

export function Contact({ askable = false }: { askable?: boolean }) {
  const c = copy.contact;
  const a = copy.amharic;
  const contact = brand.contact;
  const email = known(contact.email);
  const phone = known(contact.phoneDisplay);
  const socials = known(contact.socials) ?? [];
  const formBranches = branches.map((b) => ({ slug: b.slug, name: branchName(b) }));
  return (
    <section className="contact" id="contact" aria-labelledby="contact-heading">
      <div className="contact__inner">
        <Tibeb className="contact__tibeb" />
        <p className="contact__welcome" lang="am">
          {a.welcome}
        </p>
        <h2 id="contact-heading" className="contact__heading">
          {c.heading}
        </h2>
        <p className="contact__intro">{c.intro}</p>
        <div className="contact__grid">
          {askable ? (
            <Suspense
              fallback={<ContactForm text={c} branches={formBranches} rooms={ASK_TOPICS} />}
            >
              <AskableContactForm
                text={c}
                branches={formBranches}
                rooms={ASK_TOPICS}
                topics={ASK_TOPICS}
                thumbs={GALLERY_THUMBS}
              />
            </Suspense>
          ) : (
            <ContactForm text={c} branches={formBranches} rooms={ASK_TOPICS} />
          )}
          <dl className="contact__details">
            {email && (
              <>
                <dt>{c.emailLabel}</dt>
                <dd>
                  <a href={`mailto:${email}`}>{email}</a>
                </dd>
              </>
            )}
            {phone && (
              <>
                <dt>{c.phoneLabel}</dt>
                <dd>
                  {contact.phoneIsDemo ? (
                    phone
                  ) : (
                    <a href={`tel:${phone.replace(/[^+\d]/g, '')}`}>{phone}</a>
                  )}
                </dd>
              </>
            )}
            {socials.length > 0 && (
              <>
                <dt>{c.socialsLabel}</dt>
                <dd>
                  <ul className="contact__socials">
                    {socials.map((s) => (
                      <li key={s.label}>
                        {s.url ? (
                          <a href={s.url} rel="noopener noreferrer" target="_blank">
                            {s.label} {s.handle}
                          </a>
                        ) : (
                          `${s.label} ${s.handle}`
                        )}
                      </li>
                    ))}
                  </ul>
                </dd>
              </>
            )}
          </dl>
        </div>
        <h3 className="contact__subheading">{c.showrooms}</h3>
        <ul className="contact__branches">
          {branches.map((b) => {
            const address = known(b.address);
            const hours = formatHours(b);
            const at = known(b.coordinates);
            return (
              <li key={b.slug}>
                <a className="contact__branch-name" href={`/showrooms/${b.slug}`}>
                  {branchName(b)}
                </a>
                {address && <span>{address}</span>}
                {hours.length > 0 && <span>{hours.join(' · ')}</span>}
                {at && (
                  <a href={directionsUrl(at)} target="_blank" rel="noopener noreferrer">
                    {copy.city.directions}
                  </a>
                )}
              </li>
            );
          })}
        </ul>
        <p className="contact__colophon">
          {brand.name}
          <span aria-hidden="true"> · </span>
          <span lang="am">{a.city}</span>
          <span aria-hidden="true"> · </span>
          <span lang="am">
            {ethiopicNumeral(ethiopianYear(new Date()))} {a.yearMark}
          </span>
        </p>
        {!askable && (
          <p className="contact__attribution" data-map-source="openfreemap">
            {REAL_MAP.source.credit}
            {hasGoogleTiles && ` · ${CITY.tiles.credit}`}
          </p>
        )}
      </div>
    </section>
  );
}
