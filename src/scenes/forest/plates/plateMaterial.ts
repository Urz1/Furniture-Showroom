/**
 * The forest plate: one full-screen pass that draws the real forest and the dive (config.ts).
 *
 * Every visible pixel comes from a real image: the filmed walk, the large still of its last frame,
 * the cut-end, macro and flat-board photos, and filmed smoke. Nothing here draws procedural wood;
 * the Stage 2 grain function (grain.glsl.ts) is only used as a mask: which photo shows where.
 *
 * The photos lie on the cut plane (GRAIN_SURFACE, the plank's top at the hand-over) and are seen
 * through the story camera: each pixel's ray is cast onto the plane, as the grain wipe does, so the
 * camera path, the macro depth of field (the pass writes the plane's depth) and the hand-over all
 * work as before. A flat log end has no parallax, so a photo of it on the plane is what a camera
 * would see.
 *
 * Output: display-referred (the footage and photos came out of real cameras), so no tone mapping,
 * only the encode for the output (colorspace_fragment). The workshop's plank is lit and tone-mapped
 * as usual; the wipe between them reads as the grain warming, ring by ring.
 */
import {
  Color,
  Matrix4,
  ShaderMaterial,
  Vector2,
  Vector3,
  Vector4,
  type DataArrayTexture,
  type Texture,
} from 'three';
import { grainWoodUniforms } from '@/scenes/grain/grainWood';
import { WOOD_TIER_FEATURES } from '@/three/materials/woodGrain';
import { grainFunctionsGlsl, grainUniformsGlsl } from '@/three/materials/woodGrain/glsl/grain.glsl';
import { noiseGlsl } from '@/three/materials/woodGrain/glsl/noise.glsl';
import { woodDefines } from '@/three/materials/woodGrain/tiers';
import type { Tier } from '@/three/quality/tiers';
import { PLATES, type PhotoPlacement } from './config';

/** Mist layers in the shader (unrolled there, so changing this means editing main()). */
export const MAX_MIST = 2;
export const MAX_BEAMS = 3;

const vertexShader = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 1.0, 1.0);
}
`;

const fragmentShader = /* glsl */ `
#define MAX_MIST ${MAX_MIST}
#define MAX_BEAMS ${MAX_BEAMS}
varying vec2 vUv;

// --- Forest walk ---
uniform sampler2D tWalk;
uniform sampler2D tWalkB;
uniform float uWalkMix;
/** Cover-fit of the walk frames: uv scale (xy) and offset (zw). */
uniform vec4 uWalkCover;
uniform sampler2D tStill;
uniform float uStill;
/** Push-in: zoom and the point it heads for (uv of the frame, v down); pan (uv) for the tilt. */
uniform float uZoom;
uniform vec2 uZoomTarget;
uniform vec2 uPan;
uniform vec3 uFootTint;
uniform float uFootExposure;
uniform float uFootBlack;
uniform float uFootSaturation;

// --- Filmed smoke (mist and beams) ---
// Each mist clip held whole on the GPU (ElementClip): one grey layer per frame.
uniform highp sampler2DArray tMist[MAX_MIST];
// Layers shown per clip: two points of the loop half a loop apart, crossfaded by uMistMix.
uniform vec2 uMistLayers[MAX_MIST];
uniform float uMistMix[MAX_MIST];
/** Per layer: intensity, scale (share of screen height), offset x, offset y. */
uniform vec4 uMist[MAX_MIST];
uniform vec2 uMistAspect[MAX_MIST];
uniform vec3 uMistColour;
uniform float uMistAmount;
/** Per beam: top x, slant, width, 0. */
uniform vec4 uBeams[MAX_BEAMS];
uniform float uBeamAmount;
uniform float uBeamSoft;
uniform float uBeamFade;
uniform vec3 uBeamColour;
uniform float uAspect;

// --- The cut end and the dive ---
uniform float uCut;
uniform sampler2D tEnd;
uniform sampler2D tMacro;
uniform sampler2D tBoard;
/** Per photo: rows 0-1 of the plane -> uv affine map (see placementMatrix). */
uniform vec4 uEndMap0;
uniform vec4 uEndMap1;
uniform vec4 uMacroMap0;
uniform vec4 uMacroMap1;
uniform vec4 uBoardMap0;
uniform vec4 uBoardMap1;
uniform vec2 uEndTexels;
uniform vec3 uEndTint;
uniform vec3 uMacroTint;
uniform vec3 uBoardTint;
/** Log outline in the end photo: centre (xy), radii (zw), and its softness. */
uniform vec4 uEndOutline;
uniform float uEndOutlineSoft;
uniform vec3 uGround;
uniform float uGroundMix;
uniform vec2 uMacroAt;
uniform float uFlat;
uniform float uPhotoSoft;
uniform vec3 uLight;

// --- Camera and plane ---
uniform mat4 uInvProj;
uniform mat4 uCamWorld;
uniform mat4 uViewProj;
uniform vec3 uCamPos;
uniform vec3 uSurface;

${grainUniformsGlsl}
${noiseGlsl}
${grainFunctionsGlsl}

const vec3 LUM = vec3(0.2126, 0.7152, 0.0722);

/** sRGB-encoded footage in, linear out, with the dawn trims. */
vec3 footMatch(vec3 lin) {
  lin *= uFootTint * exp2(uFootExposure);
  float l = dot(lin, LUM);
  return max(vec3(0.0), mix(vec3(l), lin, uFootSaturation)) + uFootBlack;
}

vec3 walkColour(vec2 uv) {
  // v down, zoomed toward the target, then panned with the camera's tilt (inside the zoom's slack).
  vec2 st = vec2(uv.x, 1.0 - uv.y);
  st = uZoomTarget + (st - uZoomTarget) / uZoom + uPan;
  // Cover fit (the still is the clip's last frame, so it shares the clip's fit).
  vec2 f = st * uWalkCover.xy + uWalkCover.zw;
  vec3 c;
  if (uStill > 0.5) {
    // The large still is a TextureLoader image: flipped on upload, so v up.
    c = texture2D(tStill, vec2(f.x, 1.0 - f.y)).rgb;
  } else {
    c = texture2D(tWalk, f).rgb;
    if (uWalkMix > 0.0) c = mix(c, texture2D(tWalkB, f).rgb, uWalkMix);
  }
  return footMatch(c);
}

/** A grey smoke layer: screen-space, scaled about the frame centre. */
float mistLayer(highp sampler2DArray clip, vec2 layers, float mixB, vec4 p, vec2 aspect, vec2 uv) {
  vec2 st = vec2((uv.x - 0.5) * uAspect, 0.5 - uv.y) / p.y;
  st = st / aspect + 0.5 + p.zw;
  // Mirror-repeat so a layer larger than the screen never shows an edge.
  st = abs(mod(st + 1.0, 2.0) - 1.0);
  float g = texture(clip, vec3(st, layers.x)).r;
  if (mixB > 0.0) g = mix(g, texture(clip, vec3(st, layers.y)).r, mixB);
  // Compression noise floor of the black background.
  return max(g - 0.02, 0.0) / 0.98;
}

float beamMask(vec2 uv) {
  float m = 0.0;
  float v = 1.0 - uv.y;
  for (int i = 0; i < MAX_BEAMS; i++) {
    vec4 b = uBeams[i];
    if (b.z <= 0.0) continue;
    float centre = b.x + b.y * v;
    float d = abs(uv.x - centre) / b.z;
    m = max(m, 1.0 - smoothstep(1.0 - uBeamSoft, 1.0, d));
  }
  return m * (1.0 - smoothstep(0.0, uBeamFade, v));
}

/** This pixel's camera ray on the cut plane (world), or a far point above the horizon. */
vec3 planeHit(out bool hit) {
  vec2 ndc = vUv * 2.0 - 1.0;
  vec4 v = uInvProj * vec4(ndc, 1.0, 1.0);
  vec3 dir = normalize(mat3(uCamWorld) * (v.xyz / v.w));
  hit = dir.y < -1e-4;
  if (!hit) return uCamPos + dir * 1e3;
  return uCamPos + dir * ((uSurface.y - uCamPos.y) / dir.y);
}

vec2 photoUv(vec2 xz, vec4 m0, vec4 m1) {
  return vec2(dot(m0.xy, xz) + m0.z, dot(m1.xy, xz) + m1.z);
}

/** A photo texel (TextureLoader images are flipped on upload: v up). */
vec3 photo(sampler2D t, vec2 uv) {
  return texture2D(t, vec2(uv.x, 1.0 - uv.y)).rgb;
}

float inPhoto(vec2 uv) {
  vec2 e = min(uv, 1.0 - uv);
  return smoothstep(0.0, 0.01, min(e.x, e.y));
}

/** Ring order at a point of the plane from the Stage 2 grain function: latewood first. */
vec2 ringOrder(vec3 hitWorld, out float r) {
  vec3 q = wg_slice((uWoodMatrix * vec4(hitWorld - uSurface, 1.0)).xyz);
  float footprint = max(length(fwidth(q)), 1e-7);
  float knotCore;
  float x = wg_ringX(q, footprint, clamp(uMacroDetail, 0.0, 1.0), knotCore, r);
  float lw = wg_latewood(x, fwidth(x));
  return vec2(lw, x);
}

float reveal(float w, float key, float soft) {
  float m = w * (1.0 + 2.0 * soft) - soft;
  return smoothstep(key - soft, key + soft, m);
}

/** The cut end and the dive: real photos on the plane, switched by real-wood-shaped masks. */
vec3 diveColour(vec3 hitWorld, bool hit) {
  vec2 xz = (hitWorld - uSurface).xz;
  vec2 uvE = photoUv(xz, uEndMap0, uEndMap1);
  vec3 col = photo(tEnd, uvE) * uEndTint;

  // Around the log: its neighbours in the photo sink into shadow (the forest floor from above).
  vec2 o = (uvE - uEndOutline.xy) / uEndOutline.zw;
  float inside = 1.0 - smoothstep(1.0 - uEndOutlineSoft, 1.0 + uEndOutlineSoft, length(o));
  col = mix(mix(col * 0.25, uGround, uGroundMix), col, inside * inPhoto(uvE));
  if (!hit) col = uGround;

  // Closer: the finer macro photo, crossfaded in as the cut-end photo gets magnified on screen
  // (a plain crossfade, like a change of lens; a shaped mask here would draw lines).
  vec2 uvM = photoUv(xz, uMacroMap0, uMacroMap1);
  float pxPerTexel = 1.0 / max(length(fwidth(uvE * uEndTexels)), 1e-6);
  float wM = smoothstep(uMacroAt.x, uMacroAt.y, pxPerTexel) * inPhoto(uvM) * inside;
  col = mix(col, photo(tMacro, uvM) * uMacroTint, wM);

  // Rings to plank: the flat-sawn board, mirror-repeated so it covers the frame (it spans the
  // plank's width, as on the plank itself), revealed in the order of the turning grain function:
  // whole years at a time, latewood a little first, softly, so no ring edge ever draws.
  float r;
  vec2 ring = ringOrder(hitWorld, r);
  float year = wg_hash11(floor(ring.y) * 3.17 + uSeed);
  float key = 0.35 * (1.0 - ring.x) + 0.65 * year;
  vec2 uvB = photoUv(xz, uBoardMap0, uBoardMap1);
  uvB = 1.0 - abs(1.0 - mod(uvB, 2.0));
  col = mix(col, photo(tBoard, uvB) * uBoardTint, reveal(uFlat, key, uPhotoSoft));
  return col * uLight;
}

/** Order in which the trunk gives way: outer rings of the cut end first, whole rings jittered. */
void main() {
  bool hit;
  vec3 world = planeHit(hit);
  vec3 col = vec3(0.0);
  if (uCut < 1.0) col = walkColour(vUv);
  if (uCut > 0.0) {
    // A plain film dissolve from the trunk to its cut end (a shaped mask here reads as animation).
    col = mix(col, diveColour(world, hit), uCut);
  }

  // Filmed smoke: mist everywhere, the soft plate again inside the beams.
  float mist = 0.0;
  // Unrolled: WebGL 2 only allows constant indices into sampler arrays (MAX_MIST is 2).
  if (uMist[0].x > 0.0)
    mist += uMist[0].x * mistLayer(tMist[0], uMistLayers[0], uMistMix[0], uMist[0], uMistAspect[0], vUv);
  if (uMist[1].x > 0.0)
    mist += uMist[1].x * mistLayer(tMist[1], uMistLayers[1], uMistMix[1], uMist[1], uMistAspect[1], vUv);
  col += uMistColour * mist * uMistAmount;
  if (uBeamAmount > 0.0) {
    float smoke = mistLayer(tMist[0], uMistLayers[0], uMistMix[0], vec4(1.0, 0.8, uMist[0].zw), uMistAspect[0], vUv);
    col += uBeamColour * beamMask(vUv) * (0.35 + smoke) * uBeamAmount;
  }

  // The plane's depth (macro depth of field); the walk and the sky stay at the far plane.
  vec4 clip = uViewProj * vec4(world, 1.0);
  gl_FragDepth = hit && uCut > 0.0 ? clamp(clip.z / clip.w * 0.5 + 0.5, 0.0, 1.0) : 1.0;

  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}
`;

/** Rows of the plane (x, z, m) -> photo uv map for a placement on a photo of the given aspect. */
export function placementRows(
  p: PhotoPlacement,
  aspect: number,
  row0: Vector4,
  row1: Vector4,
): void {
  // uv per metre: width covers 1 in u; height = width / aspect covers 1 in v.
  const su = 1 / p.width;
  const sv = aspect / p.width;
  const c = Math.cos(p.angle);
  const s = Math.sin(p.angle);
  // Plane point d = (x - at.x, z - at.z), turned by -angle into the photo's frame (u right, v down
  // = +z toward the camera).
  // u = uv.u + su * ( c*dx + s*dz ), v = uv.v + sv * (-s*dx + c*dz)
  row0.set(su * c, su * s, p.uv[0] - su * (c * p.at[0] + s * p.at[1]), 0);
  row1.set(-sv * s, sv * c, p.uv[1] - sv * (-s * p.at[0] + c * p.at[1]), 0);
}

export interface ForestPlateUniforms {
  [name: string]: { value: unknown };
  tWalk: { value: Texture | null };
  tWalkB: { value: Texture | null };
  uWalkMix: { value: number };
  uWalkCover: { value: Vector4 };
  tStill: { value: Texture | null };
  uStill: { value: number };
  uZoom: { value: number };
  uZoomTarget: { value: Vector2 };
  uPan: { value: Vector2 };
  uFootTint: { value: Vector3 };
  uFootExposure: { value: number };
  uFootBlack: { value: number };
  uFootSaturation: { value: number };
  tMist: { value: (DataArrayTexture | null)[] };
  uMistLayers: { value: Vector2[] };
  uMistMix: { value: number[] };
  uMist: { value: Vector4[] };
  uMistAspect: { value: Vector2[] };
  uMistColour: { value: Color };
  uMistAmount: { value: number };
  uBeams: { value: Vector4[] };
  uBeamAmount: { value: number };
  uBeamSoft: { value: number };
  uBeamFade: { value: number };
  uBeamColour: { value: Color };
  uAspect: { value: number };
  uCut: { value: number };
  tEnd: { value: Texture | null };
  tMacro: { value: Texture | null };
  tBoard: { value: Texture | null };
  uEndMap0: { value: Vector4 };
  uEndMap1: { value: Vector4 };
  uMacroMap0: { value: Vector4 };
  uMacroMap1: { value: Vector4 };
  uBoardMap0: { value: Vector4 };
  uBoardMap1: { value: Vector4 };
  uEndTexels: { value: Vector2 };
  uEndTint: { value: Vector3 };
  uMacroTint: { value: Vector3 };
  uBoardTint: { value: Vector3 };
  uEndOutline: { value: Vector4 };
  uEndOutlineSoft: { value: number };
  uGround: { value: Color };
  uGroundMix: { value: number };
  uMacroAt: { value: Vector2 };
  uFlat: { value: number };
  uPhotoSoft: { value: number };
  uLight: { value: Vector3 };
  uInvProj: { value: Matrix4 };
  uCamWorld: { value: Matrix4 };
  uViewProj: { value: Matrix4 };
  uCamPos: { value: Vector3 };
  uSurface: { value: Vector3 };
}

export type ForestPlateMaterial = ShaderMaterial & { uniforms: ForestPlateUniforms };

export function createForestPlateMaterial(
  tier: Tier,
  surface: readonly [number, number, number],
): ForestPlateMaterial {
  const f = PLATES.footage;
  const ph = PLATES.photos;
  const uniforms: ForestPlateUniforms = {
    tWalk: { value: null },
    tWalkB: { value: null },
    uWalkMix: { value: 0 },
    uWalkCover: { value: new Vector4(1, 1, 0, 0) },
    tStill: { value: null },
    uStill: { value: 0 },
    uZoom: { value: 1 },
    uZoomTarget: { value: new Vector2(...PLATES.walk.pushTarget) },
    uPan: { value: new Vector2() },
    uFootTint: { value: new Vector3(...f.tint) },
    uFootExposure: { value: f.exposure },
    uFootBlack: { value: f.black },
    uFootSaturation: { value: f.saturation },
    tMist: { value: Array.from({ length: MAX_MIST }, () => null) },
    uMistLayers: { value: Array.from({ length: MAX_MIST }, () => new Vector2()) },
    uMistMix: { value: Array.from({ length: MAX_MIST }, () => 0) },
    uMist: { value: Array.from({ length: MAX_MIST }, () => new Vector4()) },
    uMistAspect: { value: Array.from({ length: MAX_MIST }, () => new Vector2(16 / 9, 1)) },
    uMistColour: { value: new Color(PLATES.mist.colour) },
    uMistAmount: { value: 1 },
    uBeams: {
      value: Array.from({ length: MAX_BEAMS }, (_, i) => {
        const b = PLATES.beams.list[i];
        return b ? new Vector4(b.x, b.slant, b.width, 0) : new Vector4();
      }),
    },
    uBeamAmount: { value: 0 },
    uBeamSoft: { value: PLATES.beams.soft },
    uBeamFade: { value: PLATES.beams.fadeTo },
    uBeamColour: { value: new Color(PLATES.beams.colour) },
    uAspect: { value: 16 / 9 },
    uCut: { value: 0 },
    tEnd: { value: null },
    tMacro: { value: null },
    tBoard: { value: null },
    uEndMap0: { value: new Vector4() },
    uEndMap1: { value: new Vector4() },
    uMacroMap0: { value: new Vector4() },
    uMacroMap1: { value: new Vector4() },
    uBoardMap0: { value: new Vector4() },
    uBoardMap1: { value: new Vector4() },
    uEndTexels: { value: new Vector2(ph.widths.end[tier], ph.widths.end[tier]) },
    uEndTint: { value: new Vector3(1, 1, 1) },
    uMacroTint: { value: new Vector3(1, 1, 1) },
    uBoardTint: { value: new Vector3(1, 1, 1) },
    uEndOutline: {
      value: new Vector4(...ph.endOutline.centre, ...ph.endOutline.radius),
    },
    uEndOutlineSoft: { value: ph.endOutline.soft },
    uGround: { value: new Color(ph.ground) },
    uGroundMix: { value: ph.groundMix },
    uMacroAt: { value: new Vector2(...ph.macroAt) },
    uFlat: { value: 0 },
    uPhotoSoft: { value: ph.soft },
    uLight: { value: new Vector3(1, 1, 1) },
    uInvProj: { value: new Matrix4() },
    uCamWorld: { value: new Matrix4() },
    uViewProj: { value: new Matrix4() },
    uCamPos: { value: new Vector3() },
    uSurface: { value: new Vector3(...surface) },
  };
  // The wood uniforms are the shared hero-log objects: the masks follow this frame's grain.
  const material = new ShaderMaterial({
    uniforms: { ...grainWoodUniforms, ...uniforms },
    vertexShader,
    fragmentShader: `${woodDefines(WOOD_TIER_FEATURES[tier])}\n${fragmentShader}`,
    depthTest: false,
    depthWrite: true,
    toneMapped: false,
  }) as ForestPlateMaterial;
  return material;
}
