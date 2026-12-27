/**
 * The full-screen composite of the story renderer. Two jobs, in one pass:
 *
 * 1. Grain wipe (hand-over window): blends display target A (forest) into B (workshop) with a
 *    mask made of the grain itself. Each pixel's camera ray is cast onto the shared wood plane
 *    (the forest's cut face = the plank's top face, GRAIN_SURFACE), turned into wood space with the
 *    shared uWoodMatrix and run through the same ring function the material draws (wg_ringX), so
 *    the wipe follows the very rings on screen: latewood lines go first, then it spreads through
 *    the earlywood, whole rings shifted a little by a per-year hash, with slow noise so it never
 *    reads as a straight edge. Low tier: a soft crossfade shaped by the rings only.
 *
 * 2. Macro depth of field (high tier): circle of confusion from depth, golden-angle gather.
 *
 * Inputs are display targets (already tone-mapped sRGB, see displayTarget.ts), so the output is
 * written as is: no tone mapping or colour conversion here.
 */
import { Color, Matrix4, ShaderMaterial, Vector2, Vector3, type Texture } from 'three';
import { CITY } from '@/scenes/city/config';
import { GRAIN } from '@/scenes/grain/config';
import { SHOWROOM } from '@/scenes/showroom/config';
import { grainWoodUniforms } from '@/scenes/grain/grainWood';
import { WOOD_TIER_FEATURES, type WoodUniforms } from '@/three/materials/woodGrain';
import { grainFunctionsGlsl, grainUniformsGlsl } from '@/three/materials/woodGrain/glsl/grain.glsl';
import { noiseGlsl } from '@/three/materials/woodGrain/glsl/noise.glsl';
import { woodDefines } from '@/three/materials/woodGrain/tiers';
import type { Tier } from '@/three/quality/tiers';

const vertexShader = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const fragmentShader = /* glsl */ `
#include <packing>
varying vec2 vUv;
uniform sampler2D tA;
uniform sampler2D tB;
uniform sampler2D dA;
uniform sampler2D dB;
/** 0 = show A only (depth of field on one world); 1 = blend A into B. */
uniform float uBlend;
/** How A turns into B: 0 = grain wipe (forest -> workshop), 1 = radial growth out of the table
 *  top, distorted by its grain (workshop -> showroom), 2 = plain crossfade (low tier), 3 = soft
 *  white-out through the ceiling (showroom -> city): A washes to uWhite, B comes out of it. */
uniform int uKind;
uniform vec3 uWhite;
uniform float uWhitePeak;
/** Blend progress 0..1. */
uniform float uMask;
/** World -> wood object space of the surface the rays are cast onto. */
uniform mat4 uObjInv;
/** Radial growth: centre (world), current radius (m), edge softness and grain distortion (shares
 *  of the radius). */
uniform vec3 uCentre;
uniform float uRadius;
uniform float uRadialSoft;
uniform float uGrainAmp;
uniform vec2 uSettle;
uniform float uSoft;
uniform float uYearJitter;
uniform float uNoise;
uniform float uNoiseFreq;
uniform mat4 uInvProj;
uniform mat4 uCamWorld;
uniform vec3 uCamPos;
uniform vec3 uSurface;
uniform float uNear;
uniform float uFar;
uniform float uDof;
uniform float uFocus;
uniform float uRange;
uniform float uMaxBlur;
uniform vec2 uTexel;

/** The real board photo on the plank top (ScanUniforms decal): the wipe follows its fibres. */
uniform sampler2D uScanDecal;
uniform float uScanDecalMix;
uniform vec4 uScanDecalMap0;
uniform vec4 uScanDecalMap1;
uniform float uScanDecalLum;
uniform float uPhotoGain;

${grainUniformsGlsl}
${noiseGlsl}
${grainFunctionsGlsl}

/** This pixel's camera ray cast onto the horizontal surface plane (world). Rays that never
 *  reach it (above the horizon) land far away along their own direction. */
vec3 surfaceHit() {
  vec2 ndc = vUv * 2.0 - 1.0;
  vec4 v = uInvProj * vec4(ndc, 1.0, 1.0);
  vec3 dir = normalize(mat3(uCamWorld) * (v.xyz / v.w));
  if (dir.y > -1e-4) return uCamPos + dir * 1e4;
  return uCamPos + dir * ((uSurface.y - uCamPos.y) / dir.y);
}

/** Latewood (0..1) and the ring coordinate at a surface point, as the wood material draws it. */
vec2 grainAt(vec3 hit) {
  vec3 q = wg_slice((uWoodMatrix * uObjInv * vec4(hit, 1.0)).xyz);
  float footprint = max(length(fwidth(q)), 1e-7);
  float knotCore;
  float r;
  float x = wg_ringX(q, footprint, clamp(uMacroDetail, 0.0, 1.0), knotCore, r);
  return vec2(wg_latewood(x, fwidth(x)), x);
}

/** Order in which this pixel switches to B: 0 first, 1 last. */
float wipeOrder() {
  vec3 hit = surfaceHit();
  vec3 q = wg_slice((uWoodMatrix * uObjInv * vec4(hit, 1.0)).xyz);
  float footprint = max(length(fwidth(q)), 1e-7);
  float knotCore;
  float r;
  float x = wg_ringX(q, footprint, clamp(uMacroDetail, 0.0, 1.0), knotCore, r);
  float lw = wg_latewood(x, fwidth(x));
  float order = 1.0 - lw;
  if (uScanDecalMix > 0.0) {
    // Real wood on both sides: the shape is the photo's own grain, dark fibres first (mapped and
    // mirrored exactly as on the plank, so it lines up with what is on screen).
    vec3 o = (uObjInv * vec4(hit, 1.0)).xyz;
    vec2 uv = vec2(dot(uScanDecalMap0.xy, o.xz) + uScanDecalMap0.z, dot(uScanDecalMap1.xy, o.xz) + uScanDecalMap1.z);
    uv = 1.0 - abs(1.0 - mod(uv, 2.0));
    float l = dot(texture2D(uScanDecal, vec2(uv.x, 1.0 - uv.y)).rgb, vec3(0.2126, 0.7152, 0.0722));
    order = clamp(0.5 + (l / max(uScanDecalLum, 1e-4) - 1.0) * uPhotoGain, 0.0, 1.0);
  }
#ifdef WIPE_SIMPLE
  return order;
#else
  float year = wg_hash11(floor(x) * 3.17 + uSeed);
  float n = wg_snoise(q * uNoiseFreq) * 0.5 + 0.5;
  return order * (1.0 - uYearJitter - uNoise) + year * uYearJitter + n * uNoise;
#endif
}

float viewDepth(sampler2D d, vec2 uv) {
  return -perspectiveDepthToViewZ(texture2D(d, uv).x, uNear, uFar);
}

/** Blur radius (px) for a view depth. */
float coc(float z) {
  return uMaxBlur * uDof * clamp(abs(z - uFocus) / (uFocus * uRange), 0.0, 1.0);
}

vec3 sampleColour(vec2 uv, float mask) {
  vec3 a = texture2D(tA, uv).rgb;
  if (uBlend < 0.5) return a;
  return mix(a, texture2D(tB, uv).rgb, mask);
}

float sampleDepth(vec2 uv, float mask) {
  return mask > 0.5 && uBlend > 0.5 ? viewDepth(dB, uv) : viewDepth(dA, uv);
}

/** Radial growth out of the table: B inside a radius that grows from the focus point, its edge
 *  pushed in and out by the grain (latewood lines lead), plus slow noise. Distance is measured to
 *  what this pixel sees in B: the table plane where the ray meets it first, else B's own depth
 *  (so walls and ceiling turn as the radius reaches them, not all at the end of the window). */
float radialMask() {
  vec2 ndc = vUv * 2.0 - 1.0;
  vec4 v = uInvProj * vec4(ndc, 1.0, 1.0);
  vec3 viewDir = v.xyz / v.w;
  vec3 dir = normalize(mat3(uCamWorld) * viewDir);
  // B's depth is a view-space z: the distance along this ray is z / cos(angle to the view axis).
  float tDepth = viewDepth(dB, vUv) / max(-normalize(viewDir).z, 1e-4);
  float tPlane = dir.y < -1e-4 ? (uSurface.y - uCamPos.y) / dir.y : 1e9;
  vec3 hit = uCamPos + dir * min(tPlane, tDepth);
  vec2 g = grainAt(hit);
  float n = wg_snoise(hit * uNoiseFreq / max(uRadius, 1e-3)) * 0.5 + 0.5;
  float d = distance(hit, uCentre);
  float edge = uRadius * (1.0 + uGrainAmp * (g.x - 0.5) + uNoise * (n - 0.5));
  float soft = uRadius * uRadialSoft;
  return 1.0 - smoothstep(edge - soft, edge + soft, d);
}

void main() {
  float mask = 0.0;
  if (uBlend > 0.5) {
    if (uKind == 2) {
      mask = uMask;
    } else if (uKind == 1) {
      // Everything has turned by the end of the window, whatever the radius never reached.
      mask = max(radialMask(), smoothstep(uSettle.x, uSettle.y, uMask));
    } else {
      float m = uMask * (1.0 + 2.0 * uSoft) - uSoft;
      mask = 1.0 - smoothstep(m - uSoft, m + uSoft, wipeOrder());
    }
  }
  vec3 col = sampleColour(vUv, mask);
  if (uBlend > 0.5 && uKind == 3) {
    // The worlds swap while the frame is (almost) all white; never pure white, never a step.
    float m = smoothstep(0.42, 0.58, uMask);
    col = mix(texture2D(tA, vUv).rgb, texture2D(tB, vUv).rgb, m);
    float wash = smoothstep(0.0, 0.5, uMask) * (1.0 - smoothstep(0.5, 1.0, uMask));
    col = mix(col, uWhite, uWhitePeak * wash);
  }
#ifdef DOF_TAPS
  if (uDof > 0.001) {
    float zc = sampleDepth(vUv, mask);
    float cc = coc(zc);
    vec3 sum = col;
    float wsum = 1.0;
    float radius = uMaxBlur * uDof;
    for (int i = 0; i < DOF_TAPS; i++) {
      float fi = float(i) + 0.5;
      float r = sqrt(fi / float(DOF_TAPS)) * radius;
      float a = fi * 2.39996323;
      vec2 uv = vUv + vec2(cos(a), sin(a)) * r * uTexel;
      float zs = sampleDepth(uv, mask);
      float cs = coc(zs);
      // A sharper, nearer pixel must not be blurred over by the background behind it.
      if (zs > zc) cs = min(cs, cc);
      float w = clamp(cs - r + 1.0, 0.0, 1.0);
      sum += sampleColour(uv, mask) * w;
      wsum += w;
    }
    col = sum / wsum;
  }
#endif
  gl_FragColor = vec4(col, 1.0);
}
`;

export interface CompositeUniforms {
  [name: string]: { value: unknown };
  tA: { value: Texture | null };
  tB: { value: Texture | null };
  dA: { value: Texture | null };
  dB: { value: Texture | null };
  uBlend: { value: number };
  uKind: { value: number };
  uWhite: { value: Color };
  uWhitePeak: { value: number };
  uMask: { value: number };
  uObjInv: { value: Matrix4 };
  uCentre: { value: Vector3 };
  uRadius: { value: number };
  uRadialSoft: { value: number };
  uGrainAmp: { value: number };
  uSettle: { value: Vector2 };
  uSoft: { value: number };
  uYearJitter: { value: number };
  uNoise: { value: number };
  uNoiseFreq: { value: number };
  uPhotoGain: { value: number };
  uInvProj: { value: Matrix4 };
  uCamWorld: { value: Matrix4 };
  uCamPos: { value: Vector3 };
  uSurface: { value: Vector3 };
  uNear: { value: number };
  uFar: { value: number };
  uDof: { value: number };
  uFocus: { value: number };
  uRange: { value: number };
  uMaxBlur: { value: number };
  uTexel: { value: Vector2 };
}

export type CompositeMaterial = ShaderMaterial & { uniforms: CompositeUniforms & WoodUniforms };

export function createCompositeMaterial(
  tier: Tier,
  options: { dof: boolean; surface: Vector3 },
): CompositeMaterial {
  const w = GRAIN.wipe;
  const simple = tier === 'low';
  const uniforms: CompositeUniforms = {
    tA: { value: null },
    tB: { value: null },
    dA: { value: null },
    dB: { value: null },
    uBlend: { value: 0 },
    uKind: { value: 0 },
    // The targets hold display (sRGB) values, so the wash colour is converted back to sRGB.
    uWhite: { value: new Color(CITY.whiteOut.colour).convertLinearToSRGB() },
    uWhitePeak: { value: CITY.whiteOut.peak },
    uMask: { value: 0 },
    uObjInv: { value: new Matrix4() },
    uCentre: { value: new Vector3() },
    uRadius: { value: 0 },
    uRadialSoft: { value: SHOWROOM.wipe.soft },
    uGrainAmp: { value: SHOWROOM.wipe.grainAmp },
    uSettle: { value: new Vector2(...SHOWROOM.wipe.settle) },
    uSoft: { value: simple ? w.lowSoft : w.soft },
    uYearJitter: { value: w.yearJitter },
    uNoise: { value: w.noise },
    uNoiseFreq: { value: w.noiseFreq },
    uPhotoGain: { value: w.photoGain },
    uInvProj: { value: new Matrix4() },
    uCamWorld: { value: new Matrix4() },
    uCamPos: { value: new Vector3() },
    uSurface: { value: options.surface.clone() },
    uNear: { value: 0.1 },
    uFar: { value: 100 },
    uDof: { value: 0 },
    uFocus: { value: 1 },
    uRange: { value: GRAIN.dof.range },
    uMaxBlur: { value: GRAIN.dof.maxBlur },
    uTexel: { value: new Vector2(1, 1) },
  };
  const defines = [
    woodDefines(WOOD_TIER_FEATURES[tier]),
    simple ? '#define WIPE_SIMPLE' : '',
    options.dof ? `#define DOF_TAPS ${GRAIN.dof.taps}` : '',
  ].join('\n');
  // The wood uniforms are the shared objects: the mask always sees this frame's grain values.
  const material = new ShaderMaterial({
    uniforms: { ...grainWoodUniforms, ...uniforms },
    vertexShader,
    fragmentShader: `${defines}\n${fragmentShader}`,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  }) as CompositeMaterial;
  return material;
}
