'use client';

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
}

const initial: ContactState = {
  status: 'idle',
  errors: [],
  values: { name: '', email: '', message: '', branch: '' },
};

/** The contact form. Posts to the server action (stubbed in demo mode: nothing is sent). */
export function ContactForm({
  text,
  branches,
}: {
  text: Text;
  branches: { slug: string; name: string }[];
}) {
  const [state, action, pending] = useActionState(sendContact, initial);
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
    <form key={JSON.stringify(state.values)} className="contact__form" action={action} noValidate>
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
          defaultValue={state.values.message}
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
