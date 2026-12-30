import type { Tier } from '@/three/quality/tiers';

/** Shader feature defines per quality tier. Low tier compiles a genuinely shorter shader. */
export interface WoodShaderFeatures {
  octaves: number;
  macroOctaves: number;
  rays: boolean;
  pores: boolean;
  knots: boolean;
  fibre: boolean;
}

export const WOOD_TIER_FEATURES: Record<Tier, WoodShaderFeatures> = {
  low: { octaves: 2, macroOctaves: 0, rays: false, pores: false, knots: false, fibre: false },
  medium: { octaves: 4, macroOctaves: 2, rays: true, pores: true, knots: true, fibre: false },
  high: { octaves: 5, macroOctaves: 3, rays: true, pores: true, knots: true, fibre: true },
};

/**
 * Touch screens draw the wood without its clearcoat (the oil film as a second specular layer):
 * on a phone GPU (Mali-G68) the clearcoat alone held the workshop at 7 fps, against 30 without
 * it (measured, same frame). The oiled look there comes from the base layer instead: lower
 * roughness and its full specular (see material.ts, WOOD_NO_CLEARCOAT).
 */
export const WOOD_TOUCH = { clearcoat: false } as const;

export function woodDefines(f: WoodShaderFeatures): string {
  return [
    `#define WOOD_OCTAVES ${f.octaves}`,
    `#define WOOD_MACRO_OCTAVES ${f.macroOctaves}`,
    f.rays ? '#define WOOD_RAYS' : '',
    f.pores ? '#define WOOD_PORES' : '',
    f.knots ? '#define WOOD_KNOTS' : '',
    f.fibre ? '#define WOOD_FIBRE' : '',
  ]
    .filter(Boolean)
    .join('\n');
}
