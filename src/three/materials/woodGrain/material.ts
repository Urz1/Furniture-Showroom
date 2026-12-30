/**
 * Wood grain material: a MeshPhysicalMaterial extended with onBeforeCompile, so it keeps PBR
 * lighting, shadows, environment maps and fog. The grain replaces albedo, roughness and the
 * normal, and scales the clearcoat (the oil film) and the wood's own reflection under it by the
 * local oil amount.
 */
import {
  Color,
  DataTexture,
  Matrix4,
  MeshPhysicalMaterial,
  RGBAFormat,
  Vector4,
  type IUniform,
  type Texture,
} from 'three';
import type { Tier } from '@/three/quality/tiers';
import { KNOT_LAYOUT, type WoodGrainParams } from './config';
import { grainFunctionsGlsl, grainUniformsGlsl } from './glsl/grain.glsl';
import { noiseGlsl } from './glsl/noise.glsl';
import { hasScans } from './scans';
import { isTouchScreen } from '@/three/quality/touch';
import { WOOD_TIER_FEATURES, WOOD_TOUCH, woodDefines } from './tiers';

/** Lowest clearcoat ever set, so USE_CLEARCOAT stays compiled in and oil never forces a recompile. */
const MIN_CLEARCOAT = 0.001;

let whiteTexture: DataTexture | null = null;
/** 1x1 white oil mask: "oil everywhere" until Stage 6 provides a painted mask. */
function defaultOilMask(): DataTexture {
  if (!whiteTexture) {
    whiteTexture = new DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, RGBAFormat);
    whiteTexture.needsUpdate = true;
  }
  return whiteTexture;
}

export interface WoodUniforms {
  [name: string]: IUniform;
  uWoodMatrix: IUniform<Matrix4>;
  uSliceRotation: IUniform<number>;
  uSliceOffset: IUniform<number>;
  uRingDensity: IUniform<number>;
  uTaper: IUniform<number>;
  uWobble: IUniform<number>;
  uWobbleFreq: IUniform<number>;
  uRingNoise: IUniform<number>;
  uRingNoiseFreq: IUniform<number>;
  uLatewoodWidth: IUniform<number>;
  uEdgeSoftness: IUniform<number>;
  uRingContrast: IUniform<number>;
  uYearVariation: IUniform<number>;
  uToneVariation: IUniform<number>;
  uEarlywood: IUniform<Color>;
  uLatewood: IUniform<Color>;
  uPoreColor: IUniform<Color>;
  uRayColor: IUniform<Color>;
  uPoreStrength: IUniform<number>;
  uPoreFreq: IUniform<number>;
  uPoreThreshold: IUniform<number>;
  uRingPorous: IUniform<number>;
  uRayStrength: IUniform<number>;
  uRayDensity: IUniform<number>;
  uRayWidth: IUniform<number>;
  uRayAlong: IUniform<number>;
  uRayFill: IUniform<number>;
  uFibreStrength: IUniform<number>;
  uMacroDetail: IUniform<number>;
  uOiled: IUniform<number>;
  uOilMask: IUniform<Texture>;
  uOilDarken: IUniform<number>;
  uOilSaturate: IUniform<number>;
  uOilContrast: IUniform<number>;
  uRoughnessDry: IUniform<number>;
  uRoughnessOiled: IUniform<number>;
  uOilSpecular: IUniform<number>;
  uBumpDepth: IUniform<number>;
  uSeed: IUniform<number>;
  uKnotCount: IUniform<number>;
  uKnots: IUniform<Vector4[]>;
  uKnotStrength: IUniform<number>;
  uKnotColor: IUniform<Color>;
}

/**
 * Uniforms for one virtual log. Share one object between materials (e.g. workshop plank and
 * showroom tabletop) and they show the same wood, pixel for pixel.
 */
export function createWoodUniforms(
  params: WoodGrainParams,
  woodMatrix = new Matrix4(),
): WoodUniforms {
  const u = {
    uWoodMatrix: { value: woodMatrix },
    uSliceRotation: { value: 0 },
    uSliceOffset: { value: 0 },
    uRingDensity: { value: 0 },
    uTaper: { value: 0 },
    uWobble: { value: 0 },
    uWobbleFreq: { value: 0 },
    uRingNoise: { value: 0 },
    uRingNoiseFreq: { value: 0 },
    uLatewoodWidth: { value: 0 },
    uEdgeSoftness: { value: 0 },
    uRingContrast: { value: 0 },
    uYearVariation: { value: 0 },
    uToneVariation: { value: 0 },
    uEarlywood: { value: new Color() },
    uLatewood: { value: new Color() },
    uPoreColor: { value: new Color() },
    uRayColor: { value: new Color() },
    uPoreStrength: { value: 0 },
    uPoreFreq: { value: 0 },
    uPoreThreshold: { value: 0 },
    uRingPorous: { value: 0 },
    uRayStrength: { value: 0 },
    uRayDensity: { value: 0 },
    uRayWidth: { value: 0 },
    uRayAlong: { value: 0 },
    uRayFill: { value: 0 },
    uFibreStrength: { value: 0 },
    uMacroDetail: { value: 0 },
    uOiled: { value: 0 },
    uOilMask: { value: defaultOilMask() as Texture },
    uOilDarken: { value: 0 },
    uOilSaturate: { value: 0 },
    uOilContrast: { value: 0 },
    uRoughnessDry: { value: 0 },
    uRoughnessOiled: { value: 0 },
    uOilSpecular: { value: 1 },
    uBumpDepth: { value: 0 },
    uSeed: { value: 0 },
    uKnotCount: { value: 0 },
    uKnots: { value: KNOT_LAYOUT.map((k) => new Vector4(...k)) },
    uKnotStrength: { value: 0 },
    uKnotColor: { value: new Color() },
  } satisfies WoodUniforms;
  applyWoodParams(u, params);
  return u;
}

/** Writes params into uniforms (no allocation; colours are converted sRGB -> linear in place). */
export function applyWoodParams(u: WoodUniforms, p: WoodGrainParams): void {
  u.uSliceRotation.value = p.sliceRotation;
  u.uSliceOffset.value = p.sliceOffset;
  u.uRingDensity.value = p.ringDensity;
  u.uTaper.value = p.taper;
  u.uWobble.value = p.wobble;
  u.uWobbleFreq.value = p.wobbleFreq;
  u.uRingNoise.value = p.ringNoise;
  u.uRingNoiseFreq.value = p.ringNoiseFreq;
  u.uLatewoodWidth.value = p.latewoodWidth;
  u.uEdgeSoftness.value = p.edgeSoftness;
  u.uRingContrast.value = p.ringContrast;
  u.uYearVariation.value = p.yearVariation;
  u.uToneVariation.value = p.toneVariation;
  u.uEarlywood.value.set(p.earlywood);
  u.uLatewood.value.set(p.latewood);
  u.uPoreColor.value.set(p.poreColor);
  u.uRayColor.value.set(p.rayColor);
  u.uPoreStrength.value = p.poreStrength;
  u.uPoreFreq.value = p.poreFreq;
  u.uPoreThreshold.value = p.poreThreshold;
  u.uRingPorous.value = p.ringPorous;
  u.uRayStrength.value = p.rayStrength;
  u.uRayDensity.value = p.rayDensity;
  u.uRayWidth.value = p.rayWidth;
  u.uRayAlong.value = p.rayAlong;
  u.uRayFill.value = p.rayFill;
  u.uFibreStrength.value = p.fibreStrength;
  u.uMacroDetail.value = p.macroDetail;
  u.uOiled.value = p.oiled;
  u.uOilDarken.value = p.oilDarken;
  u.uOilSaturate.value = p.oilSaturate;
  u.uOilContrast.value = p.oilContrast;
  u.uRoughnessDry.value = p.roughnessDry;
  u.uRoughnessOiled.value = p.roughnessOiled;
  u.uOilSpecular.value = p.oilSpecular;
  u.uBumpDepth.value = p.bumpDepth;
  u.uSeed.value = p.seed;
  u.uKnotCount.value = Math.max(0, Math.min(4, Math.round(p.knotCount)));
  u.uKnotStrength.value = p.knotStrength;
  u.uKnotColor.value.set(p.knotColor);
}

/**
 * Optional saw kerf (workshop plank): fragments in the slot |z - uKerfZ| < uKerfHalf on the side
 * x > uKerfX are cut away, in the mesh's own coordinates. Lower uKerfX to saw further across.
 */
export interface KerfUniforms {
  [name: string]: IUniform;
  uKerfZ: IUniform<number>;
  uKerfHalf: IUniform<number>;
  uKerfX: IUniform<number>;
}

export function createKerfUniforms(z: number, half: number): KerfUniforms {
  return { uKerfZ: { value: z }, uKerfHalf: { value: half }, uKerfX: { value: Infinity } };
}

export interface WoodGrainMaterial extends MeshPhysicalMaterial {
  userData: { woodUniforms: WoodUniforms; tier: Tier; coat: boolean };
}

/** The clearcoat a material gets for `p` (none at all where the device draws no clearcoat). */
const clearcoatFor = (p: WoodGrainParams, coat: boolean) =>
  coat ? Math.max(MIN_CLEARCOAT, p.clearcoatOiled) : 0;

export function createWoodGrainMaterial(options: {
  params: WoodGrainParams;
  tier: Tier;
  /** Pass shared uniforms to cut several meshes from the same virtual log. */
  uniforms?: WoodUniforms;
  kerf?: KerfUniforms;
}): WoodGrainMaterial {
  const kerf = options.kerf;
  const { params, tier } = options;
  const uniforms = options.uniforms ?? createWoodUniforms(params);
  // Real scans compile in only for logs that carry scan uniforms (createScanUniforms).
  const scans = hasScans(uniforms);
  const coat = WOOD_TOUCH.clearcoat || !isTouchScreen();
  const defines = `${woodDefines(WOOD_TIER_FEATURES[tier])}${scans ? '\n#define WOOD_SCANS' : ''}${coat ? '' : '\n#define WOOD_NO_CLEARCOAT'}`;

  const material = new MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: params.roughnessDry,
    metalness: 0,
    clearcoat: clearcoatFor(params, coat),
    clearcoatRoughness: params.clearcoatRoughness,
  }) as WoodGrainMaterial;
  material.userData = { woodUniforms: uniforms, tier, coat };

  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    if (kerf) Object.assign(shader.uniforms, kerf);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>\nuniform mat4 uWoodMatrix;\nvarying vec3 vWoodPos;\nvarying vec2 vWoodUv;\nvarying vec3 vWoodObj;${scans ? '\nvarying vec3 vWoodNormal;' : ''}`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\nvWoodPos = (uWoodMatrix * vec4(position, 1.0)).xyz;\nvWoodUv = uv;\nvWoodObj = position;${scans ? '\nvWoodNormal = mat3(uWoodMatrix) * objectNormal;' : ''}`,
      );
    const kerfGlsl = kerf
      ? 'if (abs(vWoodObj.z - uKerfZ) < uKerfHalf && vWoodObj.x > uKerfX) discard;\n'
      : '';
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\n${defines}\n${grainUniformsGlsl}\nvarying vec3 vWoodPos;\nvarying vec2 vWoodUv;\nvarying vec3 vWoodObj;\n${kerf ? 'uniform float uKerfZ;\nuniform float uKerfHalf;\nuniform float uKerfX;' : ''}\n${noiseGlsl}\n${grainFunctionsGlsl}`,
      )
      .replace(
        '#include <map_fragment>',
        `${kerfGlsl}WoodSample woodS = woodGrain(vWoodPos, vWoodUv);\n#include <map_fragment>`,
      )
      .replace('#include <color_fragment>', 'diffuseColor.rgb = woodS.color;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = woodS.roughness;')
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>\nnormal = wg_perturbNormal(-vViewPosition, normal, woodS.height, faceDirection);${scans ? '\nnormal = wg_scanNormal(-vViewPosition, normal, woodS);' : ''}`,
      )
      .replace(
        '#include <lights_physical_fragment>',
        // Oil: the film on top reflects (clearcoat), the wood under it hardly does (oilSpecular).
        // Without the clearcoat the base layer carries the film's reflection at full strength.
        `#include <lights_physical_fragment>
#ifdef WOOD_NO_CLEARCOAT
float wg_spec = 1.0;
#else
float wg_spec = mix(1.0, uOilSpecular, woodS.oil);
#endif
material.specularColor *= wg_spec;
material.specularColorBlended *= wg_spec;
material.specularF90 *= wg_spec;
#ifdef USE_CLEARCOAT
material.clearcoat *= woodS.oil;
#endif`,
      );
  };
  material.customProgramCacheKey = () =>
    `woodGrain:${tier}${kerf ? ':kerf' : ''}${scans ? ':scans' : ''}${coat ? '' : ':nocoat'}`;
  return material;
}

/** Keeps the clearcoat settings in sync with params (they are material properties, not uniforms). */
export function syncWoodMaterial(material: WoodGrainMaterial, p: WoodGrainParams): void {
  material.clearcoat = clearcoatFor(p, material.userData.coat);
  material.clearcoatRoughness = p.clearcoatRoughness;
}

/** Writes one numeric wood uniform. Use from useFrame for animation without a React re-render. */
export function setWoodUniform(
  material: WoodGrainMaterial,
  key: 'uSliceRotation' | 'uSliceOffset' | 'uOiled' | 'uMacroDetail',
  value: number,
): void {
  material.userData.woodUniforms[key].value = value;
}
