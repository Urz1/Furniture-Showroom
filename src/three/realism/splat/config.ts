/**
 * Gaussian-splat settings (Realism.md: Spark splats as .spz). Shared by the runtime <Splat> and
 * scripts/prepare-splat.ts, so the files a tier loads are always within its cap. No path aliases
 * here: the script imports this file directly.
 */
export const SPLAT = {
  /**
   * Most splats a tier draws (all splat meshes on screen together). prepare-splat writes one file
   * per tier at or under these counts. Spark draws each splat as two triangles, so high stays
   * under CLAUDE.md's 750k-triangle budget with room for the meshes beside it.
   */
  maxSplats: { low: 120_000, medium: 220_000, high: 340_000 },
  /**
   * Spark renderer settings per tier: maxStdDev is how far (in sigmas) each Gaussian is drawn
   * (sqrt(8) is Spark's default; less is cheaper with slightly harder edges); minAlpha skips
   * nearly transparent fragments.
   */
  renderer: {
    low: { maxStdDev: Math.sqrt(5), minAlpha: 2 / 255 },
    medium: { maxStdDev: Math.sqrt(7), minAlpha: 1 / 255 },
    high: { maxStdDev: Math.sqrt(8), minAlpha: 0.5 / 255 },
  },
} as const;

export type SplatTier = keyof typeof SPLAT.maxSplats;
