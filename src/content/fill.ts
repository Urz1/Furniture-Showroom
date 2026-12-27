/**
 * Client facts still to come. In client mode an unknown value is written in the content files as
 * a literal marker, "[[FILL: what is missing]]", so `npm run check-fills` lists it (it scans the
 * source text). A marker is never shown on screen (CLAUDE.md): every component reads such a value
 * through `known()` and leaves the field out while it is still a marker, or through `shown()` for
 * text that mixes a marker with a working label ("[[FILL: name]] (kitchen 1)" shows "Kitchen 1").
 */
import { z } from 'zod';

/** A whole value still to be filled: "[[FILL: phone]]". */
export const FILL_PATTERN = /\[\[FILL:[^\]]*\]\]/g;
export type Fill = `[[FILL: ${string}]]`;

export const fillSchema = z
  .string()
  .regex(/^\[\[FILL: [^\]]+\]\]$/, 'a [[FILL: …]] marker')
  .transform((s) => s as Fill);

/** `schema`, or a marker standing in for it. */
export function fillable<T extends z.ZodType>(schema: T) {
  return z.union([schema, fillSchema]);
}

/** Does this text hold a marker anywhere? */
export function hasFill(v: unknown): boolean {
  return typeof v === 'string' && v.includes('[[FILL:');
}

/** The value, or null while it (or any text in it) is still a marker. */
export function known<T>(v: T | Fill | null | undefined): Exclude<T, Fill> | null {
  if (v === null || v === undefined || hasFill(v)) return null;
  return v as Exclude<T, Fill>;
}

/**
 * Text with its markers taken out, for labels that carry a working name beside the marker:
 * "[[FILL: name]] (kitchen 1)" → "Kitchen 1". Null when nothing is left.
 */
export function shown(text: string): string | null {
  const rest = text
    .replace(FILL_PATTERN, '')
    .trim()
    .replace(/^\((.*)\)$/, '$1')
    .trim();
  if (!rest) return null;
  return rest.charAt(0).toUpperCase() + rest.slice(1);
}
