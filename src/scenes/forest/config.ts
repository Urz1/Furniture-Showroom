/**
 * Forest scene config (progress 0.00–0.18). Every number the forest uses lives here, with what it
 * does. World units are metres; the forest floor sits around y = 0 and the camera looks toward -z.
 * Camera keyframes for this chapter are in src/story/timeline.ts and follow FOREST.path.
 */
import type { Tier } from '@/three/quality/tiers';
import { DEFAULT_WOOD_PRESET, type WoodPresetId } from '@/three/materials/woodGrain';

export const FOREST = {
  /** Seed for every random choice in the forest, so screenshots are repeatable. */
  seed: 1931,

  /**
   * The walking path. Its centre line is x = amplitude * sin((z - hero.z) * frequency), so it
   * curves gently and ends exactly at the hero tree (x = 0).
   */
  path: {
    amplitude: 0.9,
    frequency: 0.16,
    /** Half-width (m) kept free of trunks around the camera's route. */
    clearance: 1.5,
    /** How much (m) the trodden path sits below the surrounding floor at its centre. */
    sink: 0.06,
    /** Half-width (m) of the bare, trodden strip (soil instead of moss and litter). */
    halfWidth: 0.7,
  },

  /** The tree we stop at. Its cut end becomes the growth rings in Stage 4. */
  hero: {
    x: 0,
    z: -8,
    /** Trunk radius (m) at breast height. */
    radius: 0.36,
    height: 18,
    /** Nothing else may stand closer than this (m), so the hero reads alone. */
    clearRadius: 2.4,
    /** Height (m) of the felling cut above the ground; the cut-end disc sits here. */
    cutHeight: 0.55,
    /** Wood preset for the cut end. Wanza matches the demo hero table (src/content/products.ts). */
    woodPreset: DEFAULT_WOOD_PRESET as WoodPresetId,
    /** Seed offset for the hero's own trunk shape (added to FOREST.seed). */
    seedOffset: 7,
    /** Radial segments of the hero trunk: it is seen up close, so rounder than the others. */
    radialSegments: 48,
    /** Fraction of the cut's radius that is wood; the outer rest is the bark ring. */
    woodFraction: 0.93,
    /** Felling (Stage 4): the trunk above the cut dissolves from the top down. */
    fell: {
      /** Height (m) of the soft band between visible and dissolved trunk. */
      band: 2.2,
      /** Noise (m) on the dissolve front, so it is never a straight line. */
      noise: 0.7,
      /** Spatial frequency (per m) of that noise. */
      noiseFreq: 1.3,
    },
  },

  /** Instanced standing trunks around the path. */
  trees: {
    /** Area (m) that gets 3D trunks: [minX, maxX] and [minZ, maxZ]. Beyond it, only cards. */
    x: [-18, 18] as const,
    z: [-30, 14] as const,
    /** Grid spacing (m) before jitter; about one tree per spacing² m². */
    spacing: 3.1,
    /** Jitter as a fraction of spacing, so the grid never shows. */
    jitter: 0.8,
    /** Unique trunk shapes, each one InstancedMesh (one draw call). */
    variants: 4,
    /** Trunk radius range (m) at breast height. */
    radius: [0.16, 0.34] as const,
    /** Trunk height range (m); tops disappear into fog and darkness well before this. */
    height: [14, 20] as const,
    /** Max lean (radians) from vertical. */
    lean: 0.05,
  },

  /** Trunk mesh generation (trunkGeometry.ts). */
  trunk: {
    radialSegments: 16,
    heightSegments: 30,
    /** Extra radius at the base, as a fraction of the trunk radius (root flare). */
    flare: 0.7,
    /** Height (m) over which the flare fades out. */
    flareHeight: 0.9,
    /** Number of buttress roots modulating the flare around the base. */
    roots: 5,
    /** Radius lost per metre of height (taper), as a fraction of the base radius. */
    taper: 0.022,
    /** Max sideways bend (m) of the trunk's spine over its height. */
    bend: 0.35,
    /** Bark ridge relief, as a fraction of the radius. */
    ridgeDepth: 0.05,
    /** Bark ridges around the circumference. */
    ridges: 11,
    /** How elliptical the cross-section is (0 = round). */
    ovality: 0.08,
    /** Sink (m) below the ground so trunks never float on a slope. */
    sink: 0.25,
  },

  /** Bark shading (barkMaterial.ts). */
  bark: {
    base: '#4b463f',
    /** Colour inside deep fissures. */
    fissure: '#16130f',
    /** Ridge tops catch light and are paler, slightly grey. */
    ridge: '#7a746b',
    /** Moss on the shaded side near the base. */
    moss: '#3e4a26',
    /** Fissure noise frequency around (x, z) and along (y) the trunk, per metre. */
    fissureFreq: [9, 1.6] as const,
    /** Moss grows up to this height (m), thinning out above. */
    mossHeight: 2.6,
    /** World direction moss favours (the damp side, away from the dawn sun). */
    mossSide: [0.4, 0, 1] as const,
    /** Per-tree hue/brightness variation (0..1). */
    variation: 0.18,
    roughness: 0.92,
    /** Bump strength (m of relief) from the fissure height; 0 disables. */
    bump: 0.012,
    /** Brightness at the very foot of the trunk (contact darkening), and how high (m) it fades. */
    baseDarken: 0.45,
    baseDarkHeight: 0.6,
  },

  /** Far trunks as flat camera-facing cards, deep in the fog (one draw call). */
  cards: {
    /** Cards fill a ring between the 3D trees and this distance (m) from the path centre. */
    extentX: 42,
    minZ: -60,
    maxZ: 10,
    count: 140,
    /** Card width and height range (m). */
    width: [0.35, 0.8] as const,
    height: 24,
    colour: '#0c1413',
  },

  /** Forest floor (Ground.tsx). */
  ground: {
    /** Square side (m); fog eats the edge. */
    size: 130,
    /** Grid segments per side; 128² keeps the near floor smooth for about 33k triangles. */
    segments: 128,
    /** Height waves: [amplitude m, frequency per m] pairs summed for gentle undulation. */
    waves: [
      [0.28, 0.13],
      [0.12, 0.37],
      [0.05, 0.9],
    ] as const,
    soil: '#2a2119',
    litter: '#4a3422',
    /** Brighter leaves scattered through the litter. */
    leaf: '#6b4a2a',
    moss: '#2d3a1d',
    /** Frequency (per m) of moss patches and of leaf flecks. */
    mossFreq: 0.35,
    leafFreq: 7,
    roughness: 0.97,
    bump: 0.006,
  },

  /** Dawn light (DawnLight.tsx). */
  light: {
    /** Direction toward the low sun: behind the forest and to the left, so trunks are backlit. */
    sunDirection: [-0.55, 0.32, -0.77] as const,
    sunColour: '#cfe3e6',
    /** Sun intensity at progress 0 and once the light has come up (end of beats.forestWalk). */
    sunIntensity: [0.8, 2.6] as const,
    /** Image-based ambient from the Lightformer environment. */
    environmentIntensity: [0.45, 0.8] as const,
    /** Sky colours used to build the environment map. */
    skyZenith: '#1b2a33',
    skyHorizon: '#3e5655',
    /** The bright low band where the sun is about to rise. */
    sunBand: '#9fb8b3',
    /** Ground-bounce colour (dark, damp floor). */
    groundBounce: '#121510',
    /** Shadow-map size (px) and the half-size (m) of the shadow box that follows the camera. */
    shadowMapSize: 2048,
    shadowExtent: 12,
    /** Shadow box centre is this far (m) ahead of the camera along its view. */
    shadowLead: 4,
    shadowBias: -0.0004,
    shadowNormalBias: 0.03,
    /** Shadow blur radius (texels): misty dawn light casts soft shadows. */
    shadowRadius: 6,
    /** Cool sky fill from above and dark bounce from the floor, so backlit faces aren't black. */
    fillSky: '#7d989a',
    fillGround: '#1c1f16',
    fillIntensity: [0.35, 0.75] as const,
    /**
     * Sky glow behind the trees: the fog colour brightens toward the sun, so distant trunks
     * stand as silhouettes against light mist. Strength at progress 0 and once the light is up.
     */
    glowColour: '#a8c4bf',
    glowStrength: [0.18, 0.45] as const,
    /** Higher = tighter glow around the sun. */
    glowPower: 5,
    /** Ground mist: extra fog per metre at floor level, and the height (m) over which it thins. */
    groundFog: 0.05,
    groundFogHeight: 0.9,
    /** Sky dome radius (m); inside the camera far plane, beyond all fogged geometry. */
    domeRadius: 300,
  },

  /** Light shafts (high tier only): additive cones along the sun direction, between trunks. */
  shafts: {
    count: 6,
    /** Where shafts land, relative to the path: z range and side offset range (m). */
    z: [-14, 4] as const,
    side: [1.5, 6] as const,
    length: 26,
    /** Radius (m) near the ground and at the far (sky) end. */
    radius: [0.9, 0.35] as const,
    intensity: 0.9,
    colour: '#bcd4d2',
    /** Shafts fade out when the camera is closer than this (m) to them. */
    nearFade: 2.5,
    /** Drift speed of the dust noise inside a shaft. */
    drift: 0.04,
  },

  /** Mist: soft camera-facing sprites drifting low over the floor. */
  mist: {
    /** Sprite count on high tier; multiplied by the tier's particleScale. */
    count: 240,
    /** Area covered (m) around the path. */
    x: [-14, 14] as const,
    z: [-26, 12] as const,
    /** Height range (m) of sprite centres. */
    y: [0.2, 2.4] as const,
    /** Sprite size range (m). */
    size: [2.5, 6] as const,
    /** Minimum centre height as a fraction of size, so sprites never cut hard into the floor. */
    minLift: 0.3,
    colour: '#9fb5b1',
    opacity: 0.07,
    /** Drift distance (m) and speed (rad/s) of the slow wander. */
    drift: 0.8,
    speed: 0.05,
    /** Sprites within this distance (m) of the camera fade out and are pushed aside. */
    nearFade: 2.2,
    push: 0.6,
  },

  /** Ambient sound (ForestSound.tsx), only after the visitor turns sound on. */
  sound: {
    /** Master volume of the forest bed. */
    volume: 0.35,
    /** Wind: low-passed noise whose cutoff and level gust slowly. */
    windCutoff: [260, 700] as const,
    /** Gust LFO rate (Hz). */
    gustRate: 0.07,
    /** Seconds for volume changes to glide (no clicks). */
    glide: 0.6,
    /** Optional birdsong loop in /public (CC0). null = birds off. */
    birdsUrl: null as string | null,
    birdsVolume: 0.5,
    /** Forest sound fades out across this progress range (into the grain dive). */
    fadeOut: [0.15, 0.2] as const,
  },
} as const;

/** What each quality tier draws. Low tier must stay smooth on a mid-range phone. */
export interface ForestTierConfig {
  /** Fraction of the 3D trunks kept (thinned evenly, farthest first). */
  treeFraction: number;
  /** Fraction of the far cards kept. */
  cardFraction: number;
  /** Bark and floor relief (bump) and moss/litter detail noise. */
  detail: boolean;
}

export const FOREST_TIERS: Record<Tier, ForestTierConfig> = {
  low: { treeFraction: 0.4, cardFraction: 0.5, detail: false },
  medium: { treeFraction: 0.75, cardFraction: 0.8, detail: true },
  high: { treeFraction: 1, cardFraction: 1, detail: true },
};
