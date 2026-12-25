/**
 * One grade and one camera for everything on screen (Realism.md): footage, splats and meshes go
 * through the same tone curve, LUT, grain, vignette, lens and shutter, so they read as one camera.
 * Every value the realism passes use lives here.
 */
import type { Tier } from '@/three/quality/tiers';

export const GRADE = {
  /** Meshes: AgX in-material (renderer.toneMapping); footage and splats arrive display-referred,
   *  already through a camera curve (baked splats: through this same AgX, scripts/lib/agx.ts). */
  exposure: 1,
  lut: {
    /** THE look LUT (scripts/generate-lut.ts; source in assets-src/grade/tidwood-look.cube). */
    url: '/grade/tidwood-look.png',
    /** 0 = bypass, 1 = full look. */
    intensity: 1,
  },
  grain: {
    /** Grain strength in display units at mid grey (0.02 = 2%). */
    amount: 0.028,
    /** Grain clump size in CSS px (scaled by DPR so it reads the same on every screen). */
    size: 1.35,
    /** New grain pattern this many times a second (film cadence, not the render rate). */
    fps: 24,
    /** Share of the grain that is colour (film grain is mostly luminance). */
    chroma: 0.18,
    /** Grain strength in shadows / highlights, relative to mid grey. */
    shadows: 1.15,
    highlights: 0.45,
  },
  vignette: {
    /** Darkening at the corners (0 = none). */
    amount: 0.16,
    /** Radius (0 = centre, 1 = corner) where it starts / reaches full strength. */
    start: 0.42,
    end: 1.05,
  },
  /** Final 8-bit dither (LSBs), so slow gradients (mist, sky) never band. */
  dither: 1,
} as const;

/**
 * Per-source trims, applied in each source's own material before the shared grade, to line a
 * clip or capture up with the CG (a colourist's "match" step). Neutral by default.
 * exposure in stops; black is a lift in display units; saturation is a multiplier.
 */
export const MATCH = {
  footage: { exposure: 0, black: 0, saturation: 1 },
  element: { exposure: 0, black: 0, saturation: 1 },
  /** Splats: exposure only (Spark's recolor is a multiplier). */
  splat: { exposure: 0 },
} as const;
export type MatchSource = keyof typeof MATCH;

/** The camera body and lens every view shares. */
export const LENS = {
  /** Sensor width in mm (three's filmGauge): 36 = full frame. Focal length follows from fov. */
  filmGauge: 36,
  /** Aperture (f-number) unless a camera sets userData.fStop. */
  fStop: 2.8,
  /** Depth of field per tier: largest blur radius (px at DPR 1) and gather taps. 0 taps = off. */
  dof: {
    low: { maxCocPx: 0, taps: 0 },
    medium: { maxCocPx: 9, taps: 12 },
    high: { maxCocPx: 14, taps: 24 },
  } satisfies Record<Tier, { maxCocPx: number; taps: number }>,
} as const;

export const SHUTTER = {
  /** Shutter angle as a share of the frame interval (0.5 = 180 degrees, the film default). */
  share: 0.5,
  /** Frame interval the blur is measured against (s): the blur length does not depend on fps. */
  frameInterval: 1 / 24,
  /** Motion blur only on fast moves: fades in between these screen speeds (px per frame
   *  interval at the view centre) ... */
  fadeInPx: [6, 14] as const,
  /** ... and never longer than this (px at DPR 1). */
  maxPx: 28,
  /** Samples along the blur per tier (0 = off). */
  samples: { low: 0, medium: 6, high: 10 } satisfies Record<Tier, number>,
} as const;

export const HANDHELD = {
  /** Peak rotation (degrees) per axis: pitch (x), yaw (y), roll (z). */
  rotationDeg: [0.09, 0.11, 0.05] as const,
  /** Peak translation (mm) per axis. */
  positionMm: [1.4, 1.1, 0.8] as const,
  /** Synthetic drift: sums of slow sines at these frequencies (Hz, incommensurate so it never
   *  visibly repeats), each weighted 1/f like real hand-held motion. */
  frequencies: [0.11, 0.23, 0.41, 0.67, 1.13] as const,
  /** Camera-track files: motion slower than this (s) is the operator's move, not the shake; it is
   *  removed so only the hand-held part is layered on our rig. */
  trendSeconds: 2,
  /** Track files loop with a crossfade of this length (s). */
  loopCrossfade: 1,
  /** Overall amount per tier (it costs nothing, so every tier has it). prefers-reduced-motion
   *  turns it off entirely. */
  amount: { low: 1, medium: 1, high: 1 } satisfies Record<Tier, number>,
} as const;
