/**
 * Grain scene config: the dive into the rings and out as a plank (Stage 4, progress 0.16-0.30).
 * Timings live in src/story/timeline.ts (GRAIN_TIMING, HANDOVER); this file holds how each value
 * looks: uniform ranges, light colours, depth of field and the grain-wipe mask.
 */
import { FOREST } from '@/scenes/forest/config';
import type { Tier } from '@/three/quality/tiers';
import type { Vec3 } from '@/story/timeline';

export const GRAIN = {
  /** One virtual log for the cut end and the plank: the hero tree's species. */
  woodPreset: FOREST.hero.woodPreset,

  slice: {
    /** sliceOffset (m) at the end of the drift: the slice moves off the pith, rings flow sideways. */
    driftTo: 0.09,
  },

  /**
   * Camera near plane follows the camera's height above the wood (share of it, clamped), so the
   * wood is never clipped at macro distance while depth precision stays normal elsewhere.
   */
  near: { share: 0.3, min: 0.004, max: 0.1 },

  /** macroDetail from camera distance to the wood: 0 at `far` (m) or more, 1 at `near` or less. */
  macroDetail: { near: 0.06, far: 0.6 },

  /**
   * The macro light, shared by both worlds (it sits outside the forest and workshop roots), so the
   * grain is lit the same on both sides of the hand-over. A low raking key shows the relief.
   */
  light: {
    /** Direction toward the light (normalised in code): low, from the side. */
    direction: [-0.7, 0.42, 0.35] as Vec3,
    /** Key colour at warmth 0 (dawn, matches FOREST.light.sunColour) and at warmth 1 (tungsten). */
    dawn: '#cfe3e6',
    tungsten: '#ffb36e',
    intensity: 2.4,
    /** Soft fill so the shadow side of the grain never goes black. */
    fillSky: '#8a9fa0',
    fillSkyWarm: '#e0b48a',
    fillGround: '#1c1712',
    fillIntensity: 0.55,
  },

  /** Share of the forest's dawn lights kept at full dim: the faint cold fill in the hand-over. */
  forestFloor: 0.12,

  /** Depth of field on the macro shots (high tier only). */
  dof: {
    /** Largest blur radius (px at DPR 1; scaled by the real DPR). */
    maxBlur: 9,
    /** Distance (m) from the focus plane at which blur reaches its maximum, as a share of focus. */
    range: 0.55,
    /** Golden-angle gather samples. */
    taps: 24,
  },

  /** The grain-wipe hand-over mask (src/three/post/grainWipe.ts). */
  wipe: {
    /** Softness of each pixel's switch, in mask units. */
    soft: 0.08,
    /** How much the year hash shifts whole rings in the order. */
    yearJitter: 0.22,
    /** Slow noise on the order, so the wipe never reads as a straight edge. */
    noise: 0.14,
    /** Noise frequency per metre of wood. */
    noiseFreq: 55,
    /** Low tier: a soft crossfade shaped only by the board photo's fibres. */
    lowSoft: 0.35,
    /**
     * With the real board photo on both sides, the order follows its own fibres (dark first):
     * how far one unit of relative luminance moves the order. The grain function's year hash
     * and the noise still break it up.
     */
    photoGain: 1.8,
  },

  /** The patch of wood the macro glide crosses (offsets from GRAIN_SURFACE, m): inside the disc
   *  and the plank, unit-tested. */
  macroPatch: { x: [0.0, 0.12] as const, z: [-0.12, 0.08] as const },
} as const;

/** Depth of field per tier (off on low and medium: the brief keeps DoF to the high tier). */
export const GRAIN_TIER_DOF: Record<Tier, boolean> = { low: false, medium: false, high: true };
