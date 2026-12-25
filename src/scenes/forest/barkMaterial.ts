/**
 * Bark: MeshStandardMaterial + onBeforeCompile, so it keeps PBR light, shadows and fog. Fissured
 * plates from ridged anisotropic noise in object space (the pattern sticks to each trunk), moss
 * on the damp side near the base, per-tree tint, and a derivative bump on detailed tiers.
 */
import { Color, MeshDepthMaterial, MeshStandardMaterial, RGBADepthPacking, Vector3 } from 'three';
import { FOREST } from './config';
import { applyFogGlow } from './fogGlow';
import { noiseGlsl, perturbNormalGlsl } from './glsl';

/**
 * Felling (Stage 4, hero tree only). The hero is drawn as two meshes sharing one geometry: the
 * stump keeps everything below the cut, the upper trunk everything above it and dissolves from the
 * top down as uFell goes 0 -> 1. Uniforms are shared by both materials and the shadow material.
 */
export function createFellUniforms(cutY: number, top: number) {
  const f = FOREST.hero.fell;
  return {
    uCutY: { value: cutY },
    uFellTop: { value: top },
    uFell: { value: 0 },
    uFellBand: { value: f.band as number },
    uFellNoise: { value: f.noise as number },
    uFellNoiseFreq: { value: f.noiseFreq as number },
  };
}
export type FellUniforms = ReturnType<typeof createFellUniforms>;
export type FellPart = 'stump' | 'upper';

const fellParsGlsl = /* glsl */ `
uniform float uCutY;
uniform float uFellTop;
uniform float uFell;
uniform float uFellBand;
uniform float uFellNoise;
uniform float uFellNoiseFreq;
/** 1 = trunk present, 0 = dissolved; the front falls from above the top to the cut. */
float fr_fellAlpha(vec3 obj) {
  // Cubic: the front races down the unseen top of the trunk, then slows through the view.
  float k = 1.0 - uFell;
  float front = uCutY + (uFellTop + uFellBand - uCutY) * k * k * k;
  float n = wg_snoise(obj * uFellNoiseFreq + 3.7) * uFellNoise;
  float a = 1.0 - smoothstep(front - uFellBand, front, obj.y + n);
  return a * (1.0 - smoothstep(0.85, 1.0, uFell));
}
`;

function fellFragment(part: FellPart, shadow: boolean): string {
  if (part === 'stump') return 'if (vBarkObj.y > uCutY) discard;';
  // The shadow pass cannot blend, so it drops a hashed share of fragments instead; the soft
  // shadow filter turns that into a shadow that thins out with the trunk.
  return shadow
    ? `if (vBarkObj.y < uCutY) discard;
float fellA = fr_fellAlpha(vBarkObj);
if (fellA < fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453)) discard;`
    : `if (vBarkObj.y < uCutY) discard;
float fellA = fr_fellAlpha(vBarkObj);
if (fellA <= 0.002) discard;`;
}

/** Shadow material for one part of the felled hero (directional light: customDepthMaterial). */
export function createFellDepthMaterial(fell: FellUniforms, part: FellPart): MeshDepthMaterial {
  const material = new MeshDepthMaterial({ depthPacking: RGBADepthPacking });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, fell);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBarkObj;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBarkObj = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec3 vBarkObj;\n${noiseGlsl}\n${fellParsGlsl}`,
      )
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>\n${fellFragment(part, true)}`,
      );
  };
  material.customProgramCacheKey = () => `barkFellDepth:${part}`;
  return material;
}

export function createBarkMaterial(
  detail: boolean,
  fell?: { uniforms: FellUniforms; part: FellPart },
): MeshStandardMaterial {
  const b = FOREST.bark;
  const material = new MeshStandardMaterial({ color: 0xffffff, roughness: b.roughness });
  if (fell?.part === 'upper') material.transparent = true;
  const uniforms = {
    uBarkBase: { value: new Color(b.base) },
    uBarkFissure: { value: new Color(b.fissure) },
    uBarkRidge: { value: new Color(b.ridge) },
    uBarkMoss: { value: new Color(b.moss) },
    uBarkFreq: { value: new Vector3(b.fissureFreq[0], b.fissureFreq[1], b.fissureFreq[0]) },
    uMossHeight: { value: b.mossHeight },
    uMossSide: { value: new Vector3(...b.mossSide).normalize() },
    uBarkVariation: { value: b.variation },
    uBarkBump: { value: b.bump },
    uBaseDarken: { value: b.baseDarken },
    uBaseDarkHeight: { value: b.baseDarkHeight },
    /** Tint seed for a non-instanced trunk (the hero). */
    uBarkSeed: { value: 0.37 },
  };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    if (fell) Object.assign(shader.uniforms, fell.uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uBarkSeed;
varying vec3 vBarkObj;
varying vec3 vBarkWorldN;
varying float vBarkSeed;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vBarkObj = position;
#ifdef USE_INSTANCING
  vBarkWorldN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal);
  vBarkSeed = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453);
#else
  vBarkWorldN = normalize(mat3(modelMatrix) * objectNormal);
  vBarkSeed = uBarkSeed;
#endif`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
${detail ? '#define BARK_DETAIL' : ''}
uniform vec3 uBarkBase;
uniform vec3 uBarkFissure;
uniform vec3 uBarkRidge;
uniform vec3 uBarkMoss;
uniform vec3 uBarkFreq;
uniform float uMossHeight;
uniform vec3 uMossSide;
uniform float uBarkVariation;
uniform float uBarkBump;
uniform float uBaseDarken;
uniform float uBaseDarkHeight;
varying vec3 vBarkObj;
varying vec3 vBarkWorldN;
varying float vBarkSeed;
${noiseGlsl}
${perturbNormalGlsl}
${fell ? fellParsGlsl : ''}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
${fell ? fellFragment(fell.part, false) : ''}
vec3 bp = vBarkObj + vBarkSeed * 31.0;
// Ridged noise stretched along the trunk: near-zero values are the long fissures between plates.
float n1 = wg_snoise(bp * uBarkFreq);
float plate = smoothstep(0.06, 0.42, abs(n1));
#ifdef BARK_DETAIL
  float n2 = wg_snoise(bp * uBarkFreq * vec3(2.7, 3.1, 2.7) + 4.1);
  float n3 = wg_snoise(bp * vec3(40.0, 12.0, 40.0));
#else
  float n2 = 0.0;
  float n3 = 0.0;
#endif
float barkHeight = plate * (0.75 + 0.25 * n2) + 0.08 * n3;
vec3 barkCol = mix(uBarkFissure, uBarkBase, plate);
barkCol = mix(barkCol, uBarkRidge, smoothstep(0.2, 0.9, n2) * plate * 0.6);
barkCol *= 1.0 + uBarkVariation * (vBarkSeed * 2.0 - 1.0) + 0.06 * n3;
// Moss: on the damp side, near the base, patchy.
float mossSide = smoothstep(-0.2, 0.8, dot(normalize(vBarkWorldN), uMossSide));
float mossLow = 1.0 - smoothstep(uMossHeight * 0.3, uMossHeight, vBarkObj.y);
#ifdef BARK_DETAIL
  float mossNoise = smoothstep(-0.3, 0.5, wg_snoise(bp * vec3(3.0, 1.2, 3.0) + 9.0));
#else
  float mossNoise = 0.7;
#endif
float moss = mossSide * mossLow * mossNoise * (0.5 + 0.5 * plate);
barkCol = mix(barkCol, uBarkMoss * (0.8 + 0.4 * vBarkSeed), moss);
// Damp, shaded foot of the trunk: grounds it on the floor even without shadow maps.
barkCol *= mix(uBaseDarken, 1.0, smoothstep(0.0, uBaseDarkHeight, vBarkObj.y));
diffuseColor.rgb = barkCol;
${fell?.part === 'upper' ? 'diffuseColor.a = fellA;' : ''}`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
roughnessFactor = clamp(roughnessFactor * (1.0 - 0.08 * plate) + 0.05 * moss, 0.0, 1.0);`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
#ifdef BARK_DETAIL
  normal = fr_perturbNormal(-vViewPosition, normal, barkHeight * uBarkBump, faceDirection);
#endif`,
      );
    applyFogGlow(shader, '-vViewPosition');
  };
  material.customProgramCacheKey = () => `bark:${detail ? 1 : 0}:${fell?.part ?? 'whole'}`;
  return material;
}
