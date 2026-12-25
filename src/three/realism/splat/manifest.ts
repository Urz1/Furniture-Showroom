/** Manifest written by scripts/prepare-splat.ts: public/splats/<id>/manifest.json. */
import { z } from 'zod';

const tierSchema = z.object({
  /** File name next to the manifest. */
  file: z.string(),
  count: z.number().int().positive(),
  bytes: z.number().int().positive(),
});

export const splatManifestSchema = z.object({
  id: z.string().min(1),
  tiers: z.object({ low: tierSchema, medium: tierSchema, high: tierSchema }),
  /** Bounds of the splat centres (m, three.js axes). */
  bounds: z.object({ min: z.array(z.number()).length(3), max: z.array(z.number()).length(3) }),
  /** Source file in assets-src (for LICENSES.md). */
  source: z.string(),
  /** True when the cloud was baked from a mesh rather than captured: say so wherever shown. */
  baked: z.boolean(),
});
export type SplatManifest = z.infer<typeof splatManifestSchema>;
