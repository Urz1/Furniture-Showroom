/**
 * Manifest written by scripts/encode-sequence.ts next to the frames:
 * public/sequences/<id>/manifest.json, frames in public/sequences/<id>/<tier>/<index>.<format>.
 */
import { z } from 'zod';

export const SEQUENCE_TIERS = ['low', 'medium', 'high'] as const;
export const SEQUENCE_FORMATS = ['avif', 'webp'] as const;
export type SequenceFormat = (typeof SEQUENCE_FORMATS)[number];

const tierSchema = z.object({
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  /** Formats encoded for this tier, preferred first. */
  formats: z.array(z.enum(SEQUENCE_FORMATS)).min(1),
  /** Total bytes of this tier's frames, per format. */
  bytes: z.record(z.string(), z.number().int().nonnegative()),
});

export const sequenceManifestSchema = z.object({
  id: z.string().min(1),
  /** Frames per second of the encoded sequence (after any resampling). */
  fps: z.number().positive(),
  frameCount: z.number().int().positive(),
  /** Zero-padded digits in the frame file names (0007.avif = 4). */
  digits: z.number().int().positive(),
  /** Single-channel frames (filmed elements on black): the player reads them as luminance. */
  grey: z.boolean(),
  tiers: z.object({ low: tierSchema, medium: tierSchema, high: tierSchema }),
  /** Where the frames came from (a file in assets-src), for LICENSES.md. */
  source: z.string(),
});
export type SequenceManifest = z.infer<typeof sequenceManifestSchema>;

/** Public URL of one frame. */
export function frameUrl(
  base: string,
  m: SequenceManifest,
  tier: keyof SequenceManifest['tiers'],
  index: number,
  format: SequenceFormat,
): string {
  return `${base}/${tier}/${String(index).padStart(m.digits, '0')}.${format}`;
}
