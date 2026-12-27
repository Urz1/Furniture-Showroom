'use server';

import { z } from 'zod';
import { brand } from '@/content/brand';
import { branches } from '@/content/branches';
import { collections } from '@/content/collections';

/** What the contact form sends (src/ui/ContactForm.tsx). */
const contactSchema = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.email().max(200),
  message: z.string().trim().min(1).max(4000),
  branch: z.union([z.literal(''), z.enum(branches.map((b) => b.slug) as [string, ...string[]])]),
  /** The collection asked about (a chapter's "Ask about…" on /pieces), or none. The field
   *  keeps its name "piece" for the form endpoint. */
  piece: z.union([
    z.literal(''),
    z.enum(collections.map((c) => c.category) as [string, ...string[]]),
  ]),
});

export interface ContactState {
  status: 'idle' | 'sent' | 'invalid';
  /** Fields that failed validation. */
  errors: string[];
  /** What was typed, so the form can show it again (React resets a form after its action). */
  values: { name: string; email: string; message: string; branch: string; piece: string };
}

const text = (v: FormDataEntryValue | null) => (typeof v === 'string' ? v : '');

/**
 * The contact form's server action. Validates the message; while the brand's form endpoint is
 * "stub" (demo mode, CLAUDE.md) it sends nothing anywhere and never stores the message. A real
 * client wires their destination ([[FILL: contact destination]]) here.
 */
export async function sendContact(_prev: ContactState, form: FormData): Promise<ContactState> {
  const values = {
    name: text(form.get('name')),
    email: text(form.get('email')),
    message: text(form.get('message')),
    branch: text(form.get('branch')),
    piece: text(form.get('piece')),
  };
  const parsed = contactSchema.safeParse(values);
  if (!parsed.success) {
    const errors = [...new Set(parsed.error.issues.map((i) => String(i.path[0])))];
    return { status: 'invalid', errors, values };
  }
  if (brand.contact.formEndpoint === 'stub') return { status: 'sent', errors: [], values };
  // A real endpoint is not wired yet: refuse rather than pretend it went through.
  throw new Error('Contact endpoint not configured');
}
