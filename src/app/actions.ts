'use server';

import { brand } from '@/content/brand';
import { contactErrors, contactValues, type ContactValues } from './contactSchema';

export interface ContactState {
  status: 'idle' | 'sent' | 'invalid';
  /** Fields that failed validation. */
  errors: string[];
  /** What was typed, so the form can show it again (React resets a form after its action). */
  values: ContactValues;
}

/**
 * The contact form's server action: a question, a visit request or a project, with the visitor's
 * shortlist if they attached it (src/app/contactSchema.ts). While the brand's form endpoint is
 * "stub" (demo mode, CLAUDE.md) it sends nothing anywhere and never stores the message. A real
 * client wires their destination ([[FILL: contact destination]]) here.
 */
export async function sendContact(_prev: ContactState, form: FormData): Promise<ContactState> {
  const values = contactValues(form);
  const errors = contactErrors(values, new Date());
  if (errors.length) return { status: 'invalid', errors, values };
  if (brand.contact.formEndpoint === 'stub') return { status: 'sent', errors: [], values };
  // A real endpoint is not wired yet: refuse rather than pretend it went through.
  throw new Error('Contact endpoint not configured');
}
