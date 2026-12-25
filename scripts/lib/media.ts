/**
 * Size report and checks for image sequences (public/sequences/<id>), splats (public/splats/<id>)
 * and photo sets (public/textures/<scene>/manifest.json with kind "photos"), for
 * scripts/optimise-assets.ts. A visitor downloads one tier (and one
 * format) of each, so budgets are per tier. Every shipped sequence and splat must name its source
 * in assets-src/LICENSES.md.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';

export const MEDIA_TIERS = ['low', 'medium', 'high'] as const;
type MediaTier = (typeof MEDIA_TIERS)[number];

export const mediaBudgetsSchema = z.object({
  /** KB per tier (one format) for one sequence. */
  sequenceKB: z.object({ low: z.number(), medium: z.number(), high: z.number() }),
  /** KB per tier for one splat. */
  splatKB: z.object({ low: z.number(), medium: z.number(), high: z.number() }),
  /** KB per tier for one photo set (all its photos at one tier). */
  photoKB: z.object({ low: z.number(), medium: z.number(), high: z.number() }),
  /** Per-id overrides, e.g. a long establishing shot. */
  overrides: z
    .record(z.string(), z.object({ low: z.number(), medium: z.number(), high: z.number() }))
    .default({}),
});
export type MediaBudgets = z.infer<typeof mediaBudgetsSchema>;

export interface MediaReport {
  kind: 'sequence' | 'splat' | 'photos';
  id: string;
  /** Source file (or files, for a photo set). */
  source: string;
  sources?: string[];
  /** Frames (sequence), splats (splat) or photos (photos) per tier. */
  units: Record<MediaTier, number>;
  /** Bytes per tier (sequence: its largest format, since a browser picks one). */
  bytes: Record<MediaTier, number>;
  baked?: boolean;
  /** First-pass bytes (every 8th frame) per tier, sequences only. */
  firstPassBytes?: Record<MediaTier, number>;
}

const sequenceManifest = z.object({
  id: z.string(),
  frameCount: z.number(),
  source: z.string(),
  tiers: z.record(z.string(), z.object({ bytes: z.record(z.string(), z.number()) })),
});
const splatManifest = z.object({
  id: z.string(),
  source: z.string(),
  baked: z.boolean(),
  tiers: z.record(z.string(), z.object({ count: z.number(), bytes: z.number() })),
});

const photoManifest = z.object({
  id: z.string(),
  kind: z.literal('photos'),
  sources: z.array(z.string()).min(1),
  tiers: z.record(z.string(), z.object({ files: z.array(z.string()), bytes: z.number() })),
});

/** Folders under public/textures that hold a photo set (measured here, not as scene textures). */
export function photoSetDirs(publicDir: string): string[] {
  return dirs(join(publicDir, 'textures')).filter((dir) => {
    const raw = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8')) as { kind?: string };
    return raw.kind === 'photos';
  });
}

export function measurePhotos(publicDir: string): MediaReport[] {
  return photoSetDirs(publicDir).map((dir) => {
    const m = photoManifest.parse(JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8')));
    const units = {} as Record<MediaTier, number>;
    const bytes = {} as Record<MediaTier, number>;
    for (const t of MEDIA_TIERS) {
      units[t] = m.tiers[t]?.files.length ?? 0;
      bytes[t] = m.tiers[t]?.bytes ?? 0;
    }
    return {
      kind: 'photos',
      id: m.id,
      source: m.sources.join(', '),
      sources: m.sources,
      units,
      bytes,
    };
  });
}

function dirs(root: string): string[] {
  if (!existsSync(root)) return [];
  return readdirSync(root, { withFileTypes: true })
    .filter((e) => e.isDirectory() && existsSync(join(root, e.name, 'manifest.json')))
    .map((e) => join(root, e.name))
    .sort();
}

export function measureSequences(publicDir: string, coarseStride = 8): MediaReport[] {
  return dirs(join(publicDir, 'sequences')).map((dir) => {
    const m = sequenceManifest.parse(JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8')));
    const units = {} as Record<MediaTier, number>;
    const bytes = {} as Record<MediaTier, number>;
    const firstPassBytes = {} as Record<MediaTier, number>;
    for (const t of MEDIA_TIERS) {
      units[t] = m.frameCount;
      bytes[t] = Math.max(0, ...Object.values(m.tiers[t]?.bytes ?? {}));
      // Estimate: the coarse pass is 1/stride of the frames (+ the last one).
      firstPassBytes[t] = Math.round(
        (bytes[t] * (Math.ceil(m.frameCount / coarseStride) + 1)) / m.frameCount,
      );
    }
    return { kind: 'sequence', id: m.id, source: m.source, units, bytes, firstPassBytes };
  });
}

export function measureSplats(publicDir: string): MediaReport[] {
  return dirs(join(publicDir, 'splats')).map((dir) => {
    const m = splatManifest.parse(JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8')));
    const units = {} as Record<MediaTier, number>;
    const bytes = {} as Record<MediaTier, number>;
    for (const t of MEDIA_TIERS) {
      units[t] = m.tiers[t]?.count ?? 0;
      bytes[t] = m.tiers[t]?.bytes ?? 0;
    }
    return { kind: 'splat', id: m.id, source: m.source, units, bytes, baked: m.baked };
  });
}

/** Over-budget tiers and sources missing from LICENSES.md. */
export function checkMedia(
  reports: MediaReport[],
  budgets: MediaBudgets,
  licences: string,
): string[] {
  const problems: string[] = [];
  for (const r of reports) {
    const limit =
      budgets.overrides[r.id] ??
      (r.kind === 'sequence'
        ? budgets.sequenceKB
        : r.kind === 'photos'
          ? budgets.photoKB
          : budgets.splatKB);
    for (const t of MEDIA_TIERS) {
      const kb = r.bytes[t] / 1024;
      if (kb > limit[t])
        problems.push(`${r.kind} ${r.id} ${t}: ${kb.toFixed(0)} KB exceeds ${limit[t]} KB`);
    }
    // Every source file (or its folder) must be listed.
    for (const source of r.sources ?? [r.source]) {
      const file = source.split('/').pop() ?? source;
      if (!licences.includes(file))
        problems.push(`${r.kind} ${r.id}: source ${source} is not in assets-src/LICENSES.md`);
    }
  }
  return problems;
}
