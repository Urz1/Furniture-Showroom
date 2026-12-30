/** Quality tiers. Every scene must have a working "low" path (see CLAUDE.md). */
export const TIERS = ['low', 'medium', 'high'] as const;
export type Tier = (typeof TIERS)[number];

export function isTier(value: unknown): value is Tier {
  return typeof value === 'string' && (TIERS as readonly string[]).includes(value);
}

export interface TierSettings {
  /** Device pixel ratio range passed to <Canvas dpr>; max is capped by the device's own DPR. */
  dpr: [min: number, max: number];
  /** MSAA on the default framebuffer. Off when post-processing (SMAA) takes over. */
  antialias: boolean;
  /** Enable the post-processing stack (bloom, noise, vignette, SMAA). */
  postprocessing: boolean;
  /** Depth of field on macro shots. */
  depthOfField: boolean;
  /** Multiplier on every particle count (mist, dust, sawdust). */
  particleScale: number;
  /** Max texture size in px requested from the asset loader. */
  maxTextureSize: number;
  /** Real-time shadow maps (soft PCF) from the key light. */
  shadows: boolean;
  /** Volumetric-looking light shafts (additive cone meshes). */
  lightShafts: boolean;
  /**
   * Resolution of the off-screen world passes (hand-overs, doorways, macro depth of field) as a
   * share of the screen's. Those frames draw two worlds and a full-screen blend, so at full size
   * they were GPU-bound on a mid-range laptop at 1080p (100-350 ms spikes, measured on Iris Xe);
   * they are soft or moving anyway, so the blend upscales them unnoticed.
   */
  offscreenScale: number;
  /** Adaptive resolution (AdaptiveResolution.tsx): the lowest share of the tier's DPR it may
   *  drop to when frames run slow. */
  minResolution: number;
}

export const TIER_SETTINGS: Record<Tier, TierSettings> = {
  low: {
    dpr: [1, 1],
    antialias: false,
    postprocessing: false,
    depthOfField: false,
    particleScale: 0.25,
    maxTextureSize: 1024,
    shadows: false,
    lightShafts: false,
    offscreenScale: 1,
    minResolution: 0.6,
  },
  medium: {
    dpr: [1, 1.5],
    antialias: false,
    postprocessing: true,
    depthOfField: false,
    particleScale: 0.6,
    maxTextureSize: 2048,
    shadows: true,
    lightShafts: false,
    offscreenScale: 0.75,
    minResolution: 0.6,
  },
  high: {
    dpr: [1, 2],
    antialias: false,
    postprocessing: true,
    depthOfField: true,
    particleScale: 1,
    maxTextureSize: 4096,
    shadows: true,
    lightShafts: true,
    offscreenScale: 0.6,
    minResolution: 0.55,
  },
};

/** Tier used before detection finishes: conservative so the first frame is never slow. */
export const DEFAULT_TIER: Tier = 'medium';

/**
 * What touch screens leave out on top of their tier. The workshop's three shadow-casting lights
 * held a mid-range phone at 22-30 fps at rest; without their shadows it ran about 1.5x faster
 * (measured on a Mali-G68, phone pass 4). The soft contact shadows (WorkshopSet) stay.
 */
export const TOUCH_SETTINGS = {
  workshopShadows: false,
  /**
   * Off-screen world passes (hand-overs, doorways, the dive) at most at this share of the
   * screen. The grain-to-table hand-over draws the workshop, the showroom and the blend: at 0.75
   * it held the phone at 13-16 fps, which is where a swipe felt stuck. Those frames are soft or
   * moving, so the lower resolution does not show.
   */
  offscreenScale: 0.5,
} as const;
