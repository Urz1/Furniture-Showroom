import { brand } from '@/content/brand';
import { branches } from '@/content/branches';
import { copy } from '@/content/copy';
import { formatHours } from '@/content/format';
import { CITY } from '@/scenes/city/config';
import manifest from '@/scenes/city/map-manifest.json';
import { hasGoogleTiles } from '@/scenes/city/tilesKey';
import { directionsUrl } from '@/scenes/city/project';
import { ContactForm } from './ContactForm';

/**
 * After the story: how to reach the brand. The form (a stubbed server action in demo mode), email,
 * phone and socials, and every showroom with its hours and directions, as plain HTML (also the
 * no-WebGL and search-engine version of the city map). The phone and socials are text, never
 * links, while they are demo values.
 */
export function Contact() {
  const c = copy.contact;
  const contact = brand.contact;
  return (
    <section className="contact" id="contact" aria-labelledby="contact-heading">
      <div className="contact__inner">
        <h2 id="contact-heading" className="contact__heading">
          {c.heading}
        </h2>
        <p className="contact__intro">{c.intro}</p>
        <div className="contact__grid">
          <ContactForm text={c} branches={branches.map((b) => ({ slug: b.slug, name: b.name }))} />
          <dl className="contact__details">
            <dt>{c.emailLabel}</dt>
            <dd>
              <a href={`mailto:${contact.email}`}>{contact.email}</a>
            </dd>
            <dt>{c.phoneLabel}</dt>
            <dd>
              {contact.phoneIsDemo ? (
                contact.phoneDisplay
              ) : (
                <a href={`tel:${contact.phoneDisplay.replace(/[^+\d]/g, '')}`}>
                  {contact.phoneDisplay}
                </a>
              )}
            </dd>
            <dt>{c.socialsLabel}</dt>
            <dd>
              <ul className="contact__socials">
                {contact.socials.map((s) => (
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
          </dl>
        </div>
        <h3 className="contact__subheading">{c.showrooms}</h3>
        <ul className="contact__branches">
          {branches.map((b) => (
            <li key={b.slug}>
              <a className="contact__branch-name" href={`/showrooms/${b.slug}`}>
                {b.name}
              </a>
              <span>{b.address}</span>
              <span>{formatHours(b).join(' · ')}</span>
              <a href={directionsUrl(b.coordinates)} target="_blank" rel="noopener noreferrer">
                {copy.city.directions}
              </a>
            </li>
          ))}
        </ul>
        <p
          className="contact__attribution"
          data-map-source={hasGoogleTiles ? 'google' : manifest.source}
        >
          {hasGoogleTiles ? CITY.tiles.credit : manifest.attribution}
        </p>
      </div>
    </section>
  );
}
