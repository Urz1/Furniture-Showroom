/**
 * The grain function. Wood is nested growth-ring cylinders around the trunk axis (wood-space Y).
 * A surface shows what you get when you slice those cylinders: rotate the slice and rings morph
 * into plank grain. See the Stage 2 plan for the derivation; src/three/materials/woodGrain/math.ts
 * mirrors the core maths on the CPU for unit tests.
 *
 * Defines (per quality tier, see tiers.ts):
 *   WOOD_OCTAVES        base fbm octaves on the ring edges
 *   WOOD_MACRO_OCTAVES  extra octaves unlocked by uMacroDetail
 *   WOOD_RAYS           medullary rays
 *   WOOD_PORES          fine pores (else a cheap tone-only band)
 *   WOOD_KNOTS          knots
 *   WOOD_FIBRE          fine fibre streaks at macro distance
 *   WOOD_SCANS          real scans on end-grain and long-grain faces (scans.glsl.ts); needs the
 *                       vWoodNormal varying and scanUniformsGlsl
 */
import { scanApplyGlsl, scanFunctionsGlsl, scanLayerGlsl, scanUniformsGlsl } from './scans.glsl';

export const grainUniformsGlsl = /* glsl */ `
uniform mat4 uWoodMatrix;
uniform float uSliceRotation;
uniform float uSliceOffset;
uniform float uRingDensity;
uniform float uTaper;
uniform float uWobble;
uniform float uWobbleFreq;
uniform float uRingNoise;
uniform float uRingNoiseFreq;
uniform float uLatewoodWidth;
uniform float uEdgeSoftness;
uniform float uRingContrast;
uniform float uYearVariation;
uniform float uToneVariation;
uniform vec3 uEarlywood;
uniform vec3 uLatewood;
uniform vec3 uPoreColor;
uniform vec3 uRayColor;
uniform float uPoreStrength;
uniform float uPoreFreq;
uniform float uPoreThreshold;
uniform float uRingPorous;
uniform float uRayStrength;
uniform float uRayDensity;
uniform float uRayWidth;
uniform float uRayAlong;
uniform float uRayFill;
uniform float uFibreStrength;
uniform float uMacroDetail;
uniform float uOiled;
uniform sampler2D uOilMask;
uniform float uOilDarken;
uniform float uOilSaturate;
uniform float uOilContrast;
uniform float uRoughnessDry;
uniform float uRoughnessOiled;
uniform float uOilSpecular;
uniform float uBumpDepth;
uniform float uSeed;
uniform int uKnotCount;
uniform vec4 uKnots[4];
uniform float uKnotStrength;
uniform vec3 uKnotColor;
#ifdef WOOD_SCANS
${scanUniformsGlsl}
#endif
`;

export const grainFunctionsGlsl = /* glsl */ `
struct WoodSample {
  vec3 color;
  float roughness;
  float height;
  float oil;
  float fade; // 0 = detail below pixel size (far), 1 = fully resolved
#ifdef WOOD_SCANS
  vec2 uvEnd;  // end-grain scan coordinates
  vec2 uvFlat; // long-grain scan coordinates
  vec3 nEnd;   // packed scan data (normal XY, roughness), for the normal pass
  vec3 nFlat;
  float vEnd;  // how much each scan shows (0..1)
  float vFlat;
  float cover; // how much the scans' own relief replaces the procedural one (0..1)
#endif
};

/** Fade for a feature of the given wood-space period: 1 when it spans >= ~4 px, 0 below ~2 px. */
float wg_bandFade(float period, float footprint) {
  return 1.0 - smoothstep(0.25, 0.5, footprint / max(period, 1e-6));
}

/** Rotate the log under the surface: 0 = cut across the axis (rings), 1 = along it (plank). */
vec3 wg_slice(vec3 p) {
  float th = uSliceRotation * 1.5707963;
  float c = cos(th);
  float s = sin(th);
  vec3 q = vec3(p.x, c * p.y - s * p.z, s * p.y + c * p.z);
  q.z += uSliceOffset;
  return q;
}

/** Anisotropic coordinates: fibres run along the trunk, so features stretch along Y. */
vec3 wg_aniso(vec3 q, float along) {
  return vec3(q.x, q.y * along, q.z);
}

float wg_fbm(vec3 p, float footprint, float macro) {
  float sum = 0.0;
  float amp = 0.5;
  float freq = 1.0;
  float norm = 0.0;
  for (int i = 0; i < WOOD_OCTAVES + WOOD_MACRO_OCTAVES; i++) {
    float extra = float(i) - float(WOOD_OCTAVES) + 1.0;
    float unlock = i < WOOD_OCTAVES ? 1.0 : clamp(macro * float(WOOD_MACRO_OCTAVES) - extra + 1.0, 0.0, 1.0);
    float w = amp * unlock * wg_bandFade(1.0 / freq, footprint);
    if (w <= 0.0001) break;
    sum += w * wg_snoise(p * freq);
    norm += amp;
    freq *= 2.03;
    amp *= 0.5;
  }
  return norm > 0.0 ? sum / norm : 0.0;
}

/** Bump from a wood-space height (metres), using unnormalised derivatives so it is scale-correct. */
vec3 wg_perturbNormal(vec3 surfPos, vec3 surfNorm, float h, float faceDir) {
  vec3 sx = dFdx(surfPos);
  vec3 sy = dFdy(surfPos);
  vec2 dh = vec2(dFdx(h), dFdy(h));
  vec3 r1 = cross(sy, surfNorm);
  vec3 r2 = cross(surfNorm, sx);
  float det = dot(sx, r1) * faceDir;
  vec3 grad = sign(det) * (dh.x * r1 + dh.y * r2);
  return normalize(abs(det) * surfNorm - grad);
}

/**
 * Ring coordinate x at slice-space point q: integer part = year, fraction = position within the
 * year; r = distorted radius (m). Steps 1-3 of the grain (wobble + taper, ring-edge fbm, knots). Shared with the grain-wipe
 * transition (src/three/post), so its mask follows exactly the rings the material draws.
 */
float wg_ringX(vec3 q, float footprint, float macro, out float knotCore, out float r) {
  // 1. Radius with distortion: low-frequency wobble (anisotropic) and taper along the trunk.
  vec3 qa = wg_aniso(q, 0.08) * uWobbleFreq + uSeed;
  vec2 wob = vec2(wg_snoise(qa), wg_snoise(qa + 17.31)) * uWobble;
  r = length(q.xz + wob) * (1.0 + uTaper * q.y);

  // 2. Ring coordinate, with fbm roughening the ring edges.
  float x = r * uRingDensity;
  x += uRingNoise * wg_fbm(wg_aniso(q, 0.15) * uRingNoiseFreq + uSeed * 1.7, footprint * uRingNoiseFreq, macro);

  knotCore = 0.0;
#ifdef WOOD_KNOTS
  // 3. Knots: rings flow around branch axes leaving the pith.
  for (int k = 0; k < 4; k++) {
    if (k >= uKnotCount) break;
    vec4 kn = uKnots[k]; // y on pith, azimuth, sigma (m), unused
    vec3 origin = vec3(0.0, kn.x, 0.0);
    vec3 dir = normalize(vec3(cos(kn.y), 0.35, sin(kn.y)));
    vec3 rel = q - origin;
    float along = max(dot(rel, dir), 0.0);
    float d = length(rel - dir * along);
    float sigma = kn.z * (0.6 + 0.4 * smoothstep(0.0, 0.2, along));
    x += uKnotStrength * exp(-(d * d) / (sigma * sigma)) * uRingDensity * sigma;
    knotCore = max(knotCore, 1.0 - smoothstep(sigma * 0.25, sigma * 0.38, d));
  }
#endif
  return x;
}

/** Latewood amount (0..1) at ring coordinate x; ringW = fwidth(x) for antialiasing. */
float wg_latewood(float x, float ringW) {
  float year = floor(x);
  float t = fract(x);
  float h1 = wg_hash11(year + uSeed * 13.0);
  float lwWidth = clamp(uLatewoodWidth * (1.0 + uYearVariation * (h1 - 0.5) * 2.0), 0.05, 0.9);
  float lwStart = 1.0 - lwWidth;
  float lwFull = 1.0 - uEdgeSoftness * lwWidth;
  float lw = smoothstep(lwStart, lwFull, t) * (1.0 - smoothstep(1.0 - ringW, 1.0, t));
  float ringFade = 1.0 - smoothstep(0.3, 0.7, ringW);
  float lwAvg = 0.5 * lwWidth * (1.0 + uEdgeSoftness);
  return mix(lwAvg, lw, ringFade);
}

#ifdef WOOD_SCANS
${scanFunctionsGlsl}
${scanLayerGlsl}
${scanApplyGlsl}
#endif

WoodSample woodGrain(vec3 p, vec2 uv) {
  WoodSample ws;
  vec3 q = wg_slice(p);
  // Wood-space metres covered by one pixel.
  float footprint = max(length(fwidth(q)), 1e-7);
  float macro = clamp(uMacroDetail, 0.0, 1.0);
  float knotCore;
  float r;
  float x = wg_ringX(q, footprint, macro, knotCore, r);

  // 4. Earlywood -> latewood within each year, per-year variation, sharp reset at the boundary.
  float year = floor(x);
  float h2 = wg_hash11(year * 1.37 + uSeed * 7.0);
  float ringW = fwidth(x);
  float ringFade = 1.0 - smoothstep(0.3, 0.7, ringW);
  float lw = wg_latewood(x, ringW);

  // 5. Oil amount (uniform x optional local mask, Stage 6).
  float oil = clamp(uOiled * texture2D(uOilMask, uv).r, 0.0, 1.0);

  float contrast = uRingContrast * (1.0 + uOilContrast * oil);
  vec3 col = mix(uEarlywood, uLatewood, clamp(lw * contrast, 0.0, 1.0));
  col *= 1.0 - uYearVariation * 0.25 * (h2 - 0.5) * ringFade;
  // Large-scale tone streaks along the fibres (broad, so they never alias).
  col *= 1.0 + uToneVariation * wg_snoise(wg_aniso(q, 0.04) * 9.0 + uSeed * 2.3);

  float height = lw * uBumpDepth * 0.5;
  float rough = mix(uRoughnessDry, uRoughnessOiled, oil) - 0.06 * lw;

#ifdef WOOD_RAYS
  // 6. Medullary rays: thin radial ribbons in (angle, axis) cells, count growing with radius.
  {
    float band = floor(r * 8.0);
    float rayCount = max(8.0, floor(uRayDensity * 6.2831853 * (band + 0.5) / 8.0));
    float a = (atan(q.z, q.x) / 6.2831853 + 0.5) * rayCount;
    float rid = floor(a) + band * 131.0;
    float arc = (fract(a) - 0.5) * 6.2831853 * r / rayCount;
    float yc = q.y * uRayAlong + wg_hash11(rid) * 10.0;
    float yid = floor(yc);
    float fy = fract(yc) - 0.5;
    float present = step(wg_hash21(vec2(rid, yid)), uRayFill);
    float halfW = uRayWidth * max(1.0 - 4.0 * fy * fy, 0.0) * (0.5 + wg_hash21(vec2(yid, rid)));
    float rayMask = present * (1.0 - smoothstep(halfW - footprint, halfW + footprint, abs(arc)));
    float rayFade = wg_bandFade(uRayWidth * 2.0, footprint);
    float ray = mix(uRayFill * 0.15, rayMask, rayFade) * uRayStrength;
    col = mix(col, uRayColor, ray);
    rough -= 0.12 * ray;
    height += ray * uBumpDepth * 0.3;
  }
#endif

  // 6b. Real scans over the figure (scans.glsl.ts): end grain across the log, flat-sawn along it,
  // the procedural rings in between. The fine detail below stays on top as the macro layer.
  float scanCover = 0.0;
#ifdef WOOD_SCANS
  wg_applyScans(ws, q, year, lw, ringFade, oil, col, rough, height);
  scanCover = ws.cover;
#endif

  // 7. Pores: vessels along the fibres; ring-porous species keep them in the earlywood.
  float poreMask = mix(1.0, 1.0 - lw, uRingPorous);
  float photoOnly = 0.0;
#ifdef WOOD_SCANS
  poreMask *= mix(1.0, uScanPoresKept, scanCover);
  photoOnly = wg_topPair;
  poreMask *= 1.0 - photoOnly;
#endif
#ifdef WOOD_PORES
  {
    float pn = wg_snoise(wg_aniso(q, 0.12) * uPoreFreq + uSeed * 3.1);
    float pit = smoothstep(uPoreThreshold, uPoreThreshold + 0.25, pn);
    float poreFade = wg_bandFade(2.0 / uPoreFreq, footprint);
    float poreAvg = 0.12;
    float pore = mix(poreAvg, pit, poreFade) * poreMask * uPoreStrength;
    col = mix(col, uPoreColor, pore);
    rough += 0.1 * pore * (1.0 - oil);
    height -= pit * poreFade * poreMask * uBumpDepth * 0.5;
  }
#else
  col = mix(col, uPoreColor, 0.12 * poreMask * uPoreStrength);
#endif

#ifdef WOOD_FIBRE
  // 8. Fibre streaks, only once they are larger than a pixel (macro distance).
  {
    float fib = wg_snoise(vec3(q.x, q.y * 0.02, q.z) * uPoreFreq * 4.0);
    float fibFade = wg_bandFade(0.5 / uPoreFreq, footprint) * macro * (1.0 - photoOnly);
    col *= 1.0 + uFibreStrength * fib * fibFade;
    height += fib * fibFade * uBumpDepth * 0.15;
  }
#endif

#ifdef WOOD_KNOTS
  float knotKept = 1.0;
#ifdef WOOD_SCANS
  knotKept = 1.0 - ws.vEnd - ws.vFlat;
#endif
  col = mix(col, uKnotColor, knotCore * 0.85 * knotKept * (1.0 - photoOnly));
#endif

  // 9. Oil: darker and more saturated (less diffuse surface scatter), grain pops, surface levels.
  // (Not on the oiled photo: it is already a photograph of oiled wood.)
  float oilFx = oil * (1.0 - photoOnly);
  col = pow(max(col, vec3(0.0)), vec3(1.0 + uOilDarken * oilFx));
  float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = max(vec3(lum) + (col - vec3(lum)) * (1.0 + uOilSaturate * oilFx), vec3(0.0));
  height *= 1.0 - 0.6 * oil;

  ws.color = col;
  ws.roughness = clamp(rough, 0.04, 1.0);
  ws.height = height * ringFade;
  ws.oil = oil;
  ws.fade = ringFade;
  return ws;
}
`;
