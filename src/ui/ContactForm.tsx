'use client';

import { useSearchParams } from 'next/navigation';
import { useActionState } from 'react';
import { sendContact, type ContactState } from '@/app/actions';

interface Text {
  name: string;
  email: string;
  message: string;
  branch: string;
  anyBranch: string;
  send: string;
  sending: string;
  sent: string;
  invalid: string;
  about: string;
  askMessage: string;
}

const initial: ContactState = {
  status: 'idle',
  errors: [],
  values: { name: '', email: '', message: '', branch: '', piece: '' },
};

/** The contact form. Posts to the server action (stubbed in demo mode: nothing is sent). */
export function ContactForm({
  text,
  branches,
  about,
}: {
  text: Text;
  branches: { slug: string; name: string }[];
  /** The piece the visitor asked about ("Ask about this piece"): named above the form, sent
   *  along, and the message starts with it. */
  about?: { slug: string; name: string } | null;
}) {
  const [state, action, pending] = useActionState(sendContact, initial);
  const message =
    state.values.message || (about ? text.askMessage.replace('{name}', about.name) : '');
  const bad = (field: string) => state.errors.includes(field) || undefined;
  if (state.status === 'sent') {
    return (
      <p className="contact__sent" role="status">
        {text.sent}
      </p>
    );
  }
  return (
    // Keyed by the submitted values, so the fields show them again after a failed check.
    <form
      key={`${about?.slug ?? ''}:${JSON.stringify(state.values)}`}
      className="contact__form"
      action={action}
      noValidate
    >
      {about && (
        <p className="contact__about contact__wide">
          {text.about.replace('{name}', about.name)}
          <input type="hidden" name="piece" value={about.slug} />
        </p>
      )}
      <label>
        <span>{text.name}</span>
        <input
          name="name"
          defaultValue={state.values.name}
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
          defaultValue={state.values.email}
          type="email"
          autoComplete="email"
          required
          maxLength={200}
          aria-invalid={bad('email')}
        />
      </label>
      <label>
        <span>{text.branch}</span>
        <select name="branch" defaultValue={state.values.branch}>
          <option value="">{text.anyBranch}</option>
          {branches.map((b) => (
            <option key={b.slug} value={b.slug}>
              {b.name}
            </option>
          ))}
        </select>
      </label>
      <label className="contact__wide">
        <span>{text.message}</span>
        <textarea
          name="message"
          defaultValue={message}
          rows={4}
          required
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
 * The form on the pieces page: reads ?ask=<piece slug> (set by "Ask about this piece") and names
 * that piece. Needs a Suspense boundary (search params are read on the client).
 */
export function AskableContactForm({
  pieces,
  ...props
}: Omit<Parameters<typeof ContactForm>[0], 'about'> & {
  pieces: { slug: string; name: string }[];
}) {
  const ask = useSearchParams().get('ask');
  const about = pieces.find((p) => p.slug === ask) ?? null;
  return <ContactForm {...props} about={about} />;
}
