'use client';

import { useSearchParams } from 'next/navigation';
import { useActionState, useState } from 'react';
import { sendContact, type ContactState } from '@/app/actions';
import type { ContactValues } from '@/app/contactSchema';
import type { copy } from '@/content/copy';
import {
  CONTACT_INTENTS,
  isoDay,
  PROJECT_WHENS,
  SHORTLIST_UI,
  VISIT,
  VISIT_TIMES,
  type ContactIntent,
} from './pieces/config';
import { INTENT_PARAM, SEND_PARAM } from './pieces/gallery';
import { useShortlist } from './pieces/shortlist';

type Text = (typeof copy)['contact'];
type Option = { slug: string; name: string };

const initial: ContactState = {
  status: 'idle',
  errors: [],
  values: {
    intent: '',
    name: '',
    email: '',
    message: '',
    branch: '',
    piece: '',
    date: '',
    timeOfDay: '',
    room: '',
    when: '',
    saved: '',
  } satisfies ContactValues,
};

const isIntent = (v: string): v is ContactIntent =>
  (CONTACT_INTENTS as readonly string[]).includes(v);

/**
 * The contact form, with three tabs: ask a question, book a showroom visit (showroom, day, time
 * of day) or plan a project (room, timing). On /collections it also carries the visitor's
 * shortlist (the photos they saved), shown as thumbnails. Posts to the server action (stubbed in
 * demo mode: nothing is sent).
 */
export function ContactForm({
  text,
  branches,
  rooms,
  about,
  thumbs,
  initialIntent = 'ask',
  sending = false,
}: {
  text: Text;
  branches: Option[];
  /** The collections, for "Which room?". */
  rooms: Option[];
  /** What the visitor asked about (a collection's "Ask about…"): named above the form, sent
   *  along, and the message starts with it. */
  about?: Option | null;
  /** Photo id -> thumbnail URL: attaches the shortlist (the collections page only). */
  thumbs?: Record<string, string>;
  initialIntent?: ContactIntent;
  /** The visitor came from the tray's "Send to Maika": the message says so. */
  sending?: boolean;
}) {
  const [state, action, pending] = useActionState(sendContact, initial);
  const v = state.values;
  const [intent, setIntent] = useState<ContactIntent>(
    isIntent(v.intent) ? v.intent : initialIntent,
  );
  const saved = useShortlist().filter((id) => thumbs?.[id]);
  const message =
    v.message ||
    (sending && saved.length
      ? text.shortlistMessage
      : about
        ? text.askMessage.replace('{name}', about.name)
        : '');
  const bad = (field: string) => state.errors.includes(field) || undefined;
  const needsMessage = intent === 'ask' && saved.length === 0;
  if (state.status === 'sent') {
    return (
      <p className="contact__sent" role="status">
        {text.sent}
      </p>
    );
  }
  const today = new Date();
  return (
    // Keyed by the submitted values, so the fields show them again after a failed check.
    <form
      key={`${about?.slug ?? ''}:${sending}:${JSON.stringify(v)}`}
      className="contact__form"
      action={action}
      noValidate
    >
      <fieldset className="contact__intents contact__wide">
        <legend>{text.intents.label}</legend>
        {CONTACT_INTENTS.map((i) => (
          <label key={i} data-on={intent === i || undefined}>
            <input
              type="radio"
              name="intent"
              value={i}
              checked={intent === i}
              onChange={() => setIntent(i)}
            />
            <span>{text.intents[i]}</span>
          </label>
        ))}
      </fieldset>
      {about && (
        <p className="contact__about contact__wide">
          {text.about.replace('{name}', about.name)}
          <input type="hidden" name="piece" value={about.slug} />
        </p>
      )}
      {saved.length > 0 && (
        <div className="contact__shortlist contact__wide">
          <p>
            {saved.length === 1
              ? text.shortlistAboutOne
              : text.shortlistAbout.replace('{n}', String(saved.length))}
          </p>
          <ul aria-hidden="true">
            {saved.slice(0, SHORTLIST_UI.formThumbs).map((id) => (
              <li key={id}>
                <picture>
                  <img src={thumbs![id]} alt="" loading="lazy" />
                </picture>
              </li>
            ))}
            {saved.length > SHORTLIST_UI.formThumbs && (
              <li className="contact__more">+{saved.length - SHORTLIST_UI.formThumbs}</li>
            )}
          </ul>
          <input type="hidden" name="saved" value={saved.join(',')} />
        </div>
      )}
      <label>
        <span>{text.name}</span>
        <input
          name="name"
          defaultValue={v.name}
          autoComplete="name"
          required
          maxLength={120}
          aria-invalid={bad('name')}
        />
      </label>
      <label>
        <span>{text.email}</span>
        <input
          name="email"
          defaultValue={v.email}
          type="email"
          autoComplete="email"
          required
          maxLength={200}
          aria-invalid={bad('email')}
        />
      </label>
      <label className={intent === 'visit' ? 'contact__wide' : undefined}>
        <span>{text.branch}</span>
        <select name="branch" defaultValue={v.branch}>
          <option value="">{text.anyBranch}</option>
          {branches.map((b) => (
            <option key={b.slug} value={b.slug}>
              {b.name}
            </option>
          ))}
        </select>
      </label>
      {intent === 'visit' && (
        <>
          <label>
            <span>{text.visit.day}</span>
            <input
              name="date"
              type="date"
              defaultValue={v.date}
              min={isoDay(today, VISIT.minDaysAhead)}
              max={isoDay(today, VISIT.maxDaysAhead)}
              aria-invalid={bad('date')}
            />
          </label>
          <fieldset className="contact__choice">
            <legend>{text.visit.time}</legend>
            {VISIT_TIMES.map((t) => (
              <label key={t}>
                <input type="radio" name="timeOfDay" value={t} defaultChecked={v.timeOfDay === t} />
                <span>{text.visit.times[t]}</span>
              </label>
            ))}
          </fieldset>
          <p className="contact__hint contact__wide">{text.visit.note}</p>
        </>
      )}
      {intent === 'project' && (
        <>
          <label>
            <span>{text.project.room}</span>
            <select name="room" defaultValue={v.room || about?.slug || ''}>
              <option value="" />
              {rooms.map((r) => (
                <option key={r.slug} value={r.slug}>
                  {r.name}
                </option>
              ))}
            </select>
          </label>
          <fieldset className="contact__choice contact__wide">
            <legend>{text.project.when}</legend>
            {PROJECT_WHENS.map((w) => (
              <label key={w}>
                <input type="radio" name="when" value={w} defaultChecked={v.when === w} />
                <span>{text.project.whens[w]}</span>
              </label>
            ))}
          </fieldset>
        </>
      )}
      <label className="contact__wide">
        <span>{needsMessage ? text.message : text.optionalMessage}</span>
        <textarea
          name="message"
          defaultValue={message}
          rows={4}
          required={needsMessage}
          maxLength={4000}
          aria-invalid={bad('message')}
        />
      </label>
      <div className="contact__submit">
        <button type="submit" disabled={pending}>
          {pending ? text.sending : text.send}
        </button>
        <p role="status" className="contact__status">
          {state.status === 'invalid' ? text.invalid : ''}
        </p>
      </div>
    </form>
  );
}

/**
 * The form on the collections page: reads ?ask=<collection> (a chapter's or the viewer's
 * "Ask about…") and names it, and ?send=1 (the shortlist tray's "Send to Maika"), which opens
 * the visit tab with the shortlist attached, and ?intent=<tab> (the page's "ways to begin"),
 * which opens that tab. Needs a Suspense boundary (search params are read
 * on the client).
 */
export function AskableContactForm({
  topics,
  ...props
}: Omit<Parameters<typeof ContactForm>[0], 'about' | 'initialIntent' | 'sending'> & {
  topics: Option[];
}) {
  const params = useSearchParams();
  const ask = params.get('ask');
  const sending = params.get(SEND_PARAM) === '1';
  const asked = params.get(INTENT_PARAM) ?? '';
  const about = topics.find((p) => p.slug === ask) ?? null;
  const initialIntent = sending ? 'visit' : isIntent(asked) ? asked : 'ask';
  return (
    <ContactForm
      {...props}
      about={about}
      sending={sending}
      initialIntent={initialIntent}
      // A new ?ask, ?send or ?intent starts the form again on the right tab.
      key={`${ask}:${sending}:${asked}`}
    />
  );
}
