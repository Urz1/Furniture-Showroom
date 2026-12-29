/**
 * What the contact form may send (src/ui/ContactForm.tsx), checked on the server by sendContact
 * (src/app/actions.ts). Kept apart from the action so it can be tested.
 */
import { z } from 'zod';
import { branches } from '@/content/branches';
import { collections } from '@/content/collections';
import { GALLERY_IDS } from '@/ui/pieces/data';
import { CONTACT_INTENTS, isoDay, PROJECT_WHENS, VISIT, VISIT_TIMES } from '@/ui/pieces/config';
import { SHORTLIST_MAX } from '@/ui/pieces/shortlistLimits';

const optional = <T extends readonly [string, ...string[]]>(values: T) =>
  z.union([z.literal(''), z.enum(values)]);

const categories = collections.map((c) => c.category) as [string, ...string[]];
const knownPhotos = new Set(GALLERY_IDS);

/** Every field the form posts, as text. */
export const CONTACT_FIELDS = [
  'intent',
  'name',
  'email',
  'message',
  'branch',
  'piece',
  'date',
  'timeOfDay',
  'room',
  'when',
  'saved',
] as const;
export type ContactValues = Record<(typeof CONTACT_FIELDS)[number], string>;

export function contactSchema(now: Date) {
  const first = isoDay(now, VISIT.minDaysAhead - VISIT.serverSlackDays);
  const last = isoDay(now, VISIT.maxDaysAhead + VISIT.serverSlackDays);
  return z
    .object({
      intent: z.enum(CONTACT_INTENTS),
      name: z.string().trim().min(1).max(120),
      email: z.email().max(200),
      message: z.string().trim().max(4000),
      branch: optional(branches.map((b) => b.slug) as [string, ...string[]]),
      /** The collection asked about (a chapter's "Ask about…"), or none. The field keeps its
       *  name "piece" for the form endpoint. */
      piece: optional(categories),
      /** A visit: the day (YYYY-MM-DD, about a month ahead at most) and the time of day. */
      date: z.union([z.literal(''), z.iso.date().refine((d) => d >= first && d <= last)]),
      timeOfDay: optional(VISIT_TIMES),
      /** A project: the room (a collection) and when it is needed. */
      room: optional(categories),
      when: optional(PROJECT_WHENS),
      /** The visitor's shortlist: photo ids, comma separated, only real ones. */
      saved: z
        .string()
        .max(SHORTLIST_MAX * 40)
        .refine((s) => {
          if (s === '') return true;
          const ids = s.split(',');
          return ids.length <= SHORTLIST_MAX && ids.every((id) => knownPhotos.has(id));
        }),
    })
    .superRefine((v, ctx) => {
      // A question needs words, unless the shortlist says it; a visit or project may not.
      if (v.intent === 'ask' && v.message === '' && v.saved === '')
        ctx.addIssue({ code: 'custom', path: ['message'], message: 'Required' });
    });
}

/** Reads the posted form into plain text values (a missing field is ''). */
export function contactValues(form: FormData): ContactValues {
  const values = {} as ContactValues;
  for (const f of CONTACT_FIELDS) {
    const v = form.get(f);
    values[f] = typeof v === 'string' ? v : '';
  }
  if (values.intent === '') values.intent = 'ask';
  return values;
}

/** The fields that fail (empty when the message can go). */
export function contactErrors(values: ContactValues, now: Date): string[] {
  const parsed = contactSchema(now).safeParse(values);
  if (parsed.success) return [];
  return [...new Set(parsed.error.issues.map((i) => String(i.path[0])))];
}
