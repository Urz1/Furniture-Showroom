/**
 * Wood grain parameters and species presets. Colours are sRGB hex (converted to linear on upload).
 * Units: wood space is metres; ring density is growth rings per metre of radius.
 */

export interface WoodGrainParams {
  /** 0 = end grain (rings), 1 = flat-sawn plank. */
  sliceRotation: number;
  /** Distance of the slice plane from the pith, metres. Larger = flatter, wider cathedrals. */
  sliceOffset: number;
  /** Growth rings per metre of radius (1000 / ring width in mm). */
  ringDensity: number;
  /** Trunk taper along its length (relative radius change per metre); bends rings into arches. */
  taper: number;
  /** Low-frequency trunk irregularity, metres. */
  wobble: number;
  /** Spatial frequency of the wobble, per metre. */
  wobbleFreq: number;
  /** Ring-edge roughness, in ring widths. */
  ringNoise: number;
  /** Spatial frequency of the ring-edge noise, per metre. */
  ringNoiseFreq: number;
  /** Fraction of each year that is latewood. */
  latewoodWidth: number;
  /** 0 = abrupt latewood start, 1 = very gradual. */
  edgeSoftness: number;
  /** Strength of the earlywood/latewood colour difference. */
  ringContrast: number;
  /** How much ring width and tone vary from year to year (dry vs wet summers). */
  yearVariation: number;
  /** Large-scale tonal streaks along the fibres (mineral/heartwood variation), so boards don't look printed. */
  toneVariation: number;
  earlywood: string;
  latewood: string;
  poreColor: string;
  rayColor: string;
  poreStrength: number;
  /** Pore noise frequency, per metre (higher = finer pores). */
  poreFreq: number;
  /** Noise threshold above which a pore pit appears (higher = fewer pores). */
  poreThreshold: number;
  /** 0 = diffuse-porous (pores everywhere), 1 = ring-porous (pores in earlywood only). */
  ringPorous: number;
  rayStrength: number;
  /** Rays per metre of circumference. */
  rayDensity: number;
  /** Ray half-width, metres. */
  rayWidth: number;
  /** Ray cells per metre along the trunk (higher = shorter rays). */
  rayAlong: number;
  /** Fraction of ray cells that hold a ray. */
  rayFill: number;
  fibreStrength: number;
  /** 0..1: unlocks finer octaves and fibre streaks for macro shots. */
  macroDetail: number;
  /** 0..1: oil finish. */
  oiled: number;
  /** Exponent added to colour per unit of oil (darkening in linear space). */
  oilDarken: number;
  /** Saturation boost per unit of oil. */
  oilSaturate: number;
  /** Extra ring contrast per unit of oil. */
  oilContrast: number;
  roughnessDry: number;
  roughnessOiled: number;
  /**
   * Share of the wood's own surface reflection (the base specular) left at full oil. Oil soaks
   * into the surface and nearly matches the wood's refractive index (about 1.48 against 1.53), so
   * the wood-to-oil boundary reflects only 1-2% of what bare wood reflects in air: what
   * remains is the oil film on top (the clearcoat). Without this, oiled wood in a bright room shows
   * the bare wood's rough, fibre-streaked sheen over the grain (the frosty veil on the table macro).
   */
  oilSpecular: number;
  /** Clearcoat at full oil (scaled per pixel by the oil amount). */
  clearcoatOiled: number;
  clearcoatRoughness: number;
  /** Height of the surface relief (pores, latewood ridges), metres. */
  bumpDepth: number;
  /** Seed for the virtual log: same seed + same wood matrix = the same piece of wood. */
  seed: number;
  knotCount: number;
  /** How strongly rings bend around knots. */
  knotStrength: number;
  knotColor: string;
}

/** Shared defaults; presets override species-specific values. */
const base: WoodGrainParams = {
  sliceRotation: 1,
  sliceOffset: 0.12,
  ringDensity: 220,
  taper: 0.1,
  wobble: 0.006,
  wobbleFreq: 3,
  ringNoise: 0.12,
  ringNoiseFreq: 60,
  latewoodWidth: 0.35,
  edgeSoftness: 0.25,
  ringContrast: 1,
  yearVariation: 0.5,
  toneVariation: 0.14,
  earlywood: '#b9895a',
  latewood: '#8a5a33',
  poreColor: '#4f331f',
  rayColor: '#c9a37a',
  poreStrength: 0.5,
  poreFreq: 4800,
  poreThreshold: 0.64,
  ringPorous: 0.2,
  rayStrength: 0.15,
  rayDensity: 260,
  rayWidth: 0.00018,
  rayAlong: 90,
  rayFill: 0.55,
  fibreStrength: 0.16,
  macroDetail: 0,
  oiled: 0,
  oilDarken: 0.7,
  oilSaturate: 0.2,
  oilContrast: 0.5,
  roughnessDry: 0.68,
  roughnessOiled: 0.36,
  oilSpecular: 0.02,
  clearcoatOiled: 0.35,
  clearcoatRoughness: 0.32,
  bumpDepth: 0.00012,
  seed: 7.3,
  knotCount: 0,
  knotStrength: 0.6,
  knotColor: '#3b2414',
};

export const WOOD_PRESETS = {
  /** Wanza (Cordia africana): golden-brown, fast growing, diffuse-porous, faint rays. Demo default. */
  wanza: { ...base },
  /** Walnut (Juglans): dark chocolate brown, semi-ring-porous, subtle rays. */
  walnut: {
    ...base,
    ringDensity: 260,
    earlywood: '#7a5238',
    latewood: '#46291a',
    poreColor: '#2a1a10',
    rayColor: '#6e4a33',
    ringPorous: 0.4,
    rayStrength: 0.08,
    ringContrast: 0.9,
    roughnessDry: 0.62,
  },
  /** White oak (Quercus): pale honey, ring-porous with big earlywood pores, strong silver rays. */
  oak: {
    ...base,
    ringDensity: 300,
    latewoodWidth: 0.55,
    earlywood: '#cfab7e',
    latewood: '#a37b50',
    poreColor: '#6b4a2c',
    rayColor: '#e3cba6',
    ringPorous: 1,
    poreStrength: 0.75,
    poreFreq: 3200,
    poreThreshold: 0.5,
    rayStrength: 0.45,
    rayWidth: 0.0004,
    rayAlong: 35,
    rayFill: 0.7,
  },
} satisfies Record<string, WoodGrainParams>;

export type WoodPresetId = keyof typeof WOOD_PRESETS;
export const DEFAULT_WOOD_PRESET: WoodPresetId = 'wanza';

/** Seeded knot layout used when knotCount > 0: [y on pith (m), azimuth (rad), sigma (m), 0]. */
export const KNOT_LAYOUT: readonly [number, number, number, number][] = [
  [0.35, 0.6, 0.012, 0],
  [-0.4, 2.4, 0.009, 0],
  [0.9, 4.1, 0.015, 0],
  [-1.1, 5.5, 0.01, 0],
];
