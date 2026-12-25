/**
 * Real wood scans in the grain shader (WOOD_SCANS). See src/three/materials/woodGrain/scans.ts.
 *
 * Which scan a face shows depends on how it cuts the log: the face normal in slice space
 * (vWoodNormal turned by the slice) against the log axis (Y). Across the axis: end grain, mapped
 * around the pith. Along it: flat-sawn grain, fibres along the axis. In between (the slice
 * turning), the procedural grain shows. Each switch is ordered by the procedural rings, latewood
 * first and whole years jittered, so the change reads as rings turning into real wood.
 */
export const scanUniformsGlsl = /* glsl */ `
uniform float uScanMix;
uniform sampler2D uScanEndColour;
uniform sampler2D uScanEndData;
uniform vec3 uScanEndTint;
uniform vec2 uScanEndPith;
uniform float uScanEndMetres;
uniform float uScanEndRadius;
uniform vec2 uScanEndFacing;
uniform sampler2D uScanFlatColour;
uniform sampler2D uScanFlatData;
uniform vec3 uScanFlatTint;
uniform float uScanFlatMetres;
uniform vec2 uScanFlatFacing;
uniform float uScanSoft;
uniform float uScanNormalScale;
uniform float uScanReliefKept;
uniform float uScanPoresKept;
uniform float uScanTexSize;
uniform vec2 uScanMagnify;
uniform float uScanLum;
uniform vec2 uScanToneRange;
uniform sampler2D uScanDecal;
uniform float uScanDecalMix;
uniform vec4 uScanDecalMap0;
uniform vec4 uScanDecalMap1;
uniform vec3 uScanDecalTint;
uniform sampler2D uTopDry;
uniform sampler2D uTopOiled;
uniform float uTopPairMix;
uniform vec2 uTopSize;
uniform vec2 uTopPhotoMetres;
varying vec3 vWoodNormal;
`;

/** Helpers; spliced into grainFunctionsGlsl (needs wg_hash11 and the slice uniforms). */
export const scanFunctionsGlsl = /* glsl */ `
/** Share of this pixel showing the dry/oiled photo pair (set by wg_applyScans): the shader's own
 *  pores, fibres and oil effect stay off it, so it is the photographs alone. */
float wg_topPair = 0.0;
/** A direction turned by the slice (wg_slice without the offset). */
vec3 wg_sliceDir(vec3 v) {
  float th = uSliceRotation * 1.5707963;
  float c = cos(th);
  float s = sin(th);
  return vec3(v.x, c * v.y - s * v.z, s * v.y + c * v.z);
}

/**
 * 0 while one scan texel covers at most uScanMagnify.x screen pixels, 1 from uScanMagnify.y: past
 * that the scan is magnified (macro), so its own relief turns to blobs and the procedural fine
 * detail takes over the relief.
 */
float wg_scanMagnify(vec2 uv) {
  float texelsPerPixel = length(fwidth(uv)) * uScanTexSize;
  return smoothstep(uScanMagnify.x, uScanMagnify.y, 1.0 / max(texelsPerPixel, 1e-6));
}

/** Share of a layer showing at weight w for a pixel whose ring order is key (0 first, 1 last). */
float wg_reveal(float w, float key, float soft) {
  float m = w * (1.0 + 2.0 * soft) - soft;
  return smoothstep(key - soft, key + soft, m);
}

/** Normal from a tangent-space map without stored tangents (cotangent frame from derivatives). */
vec3 wg_cotangentNormal(vec3 p, vec3 n, vec2 uv, vec3 ts) {
  vec3 dp1 = dFdx(p);
  vec3 dp2 = dFdy(p);
  vec2 duv1 = dFdx(uv);
  vec2 duv2 = dFdy(uv);
  vec3 dp2perp = cross(dp2, n);
  vec3 dp1perp = cross(n, dp1);
  vec3 t = dp2perp * duv1.x + dp1perp * duv2.x;
  vec3 b = dp2perp * duv1.y + dp1perp * duv2.y;
  float invmax = inversesqrt(max(max(dot(t, t), dot(b, b)), 1e-20));
  return normalize(mat3(t * invmax, b * invmax, n) * ts);
}

/** Tangent-space normal from packed scan data (RG = normal XY, GL convention). */
vec3 wg_scanTs(vec3 data) {
  vec2 xy = (data.xy * 2.0 - 1.0) * uScanNormalScale;
  return vec3(xy, sqrt(max(1.0 - dot(xy, xy), 0.0)));
}
`;

/** Needs the WoodSample struct; spliced into grainFunctionsGlsl before woodGrain(). */
export const scanApplyGlsl = /* glsl */ `
/** Blends the scans' normals into n (view space) by how much each scan shows. */
vec3 wg_scanNormal(vec3 p, vec3 n, WoodSample s) {
  vec3 nE = wg_cotangentNormal(p, n, s.uvEnd, wg_scanTs(s.nEnd));
  vec3 nF = wg_cotangentNormal(p, n, s.uvFlat, wg_scanTs(s.nFlat));
  return normalize(n * max(1.0 - s.vEnd - s.vFlat, 0.0) + nE * s.vEnd + nF * s.vFlat);
}
`;

/** The colour, roughness and relief part, called from woodGrain() (grain.glsl.ts step 6b). */
export const scanLayerGlsl = /* glsl */ `
void wg_applyScans(inout WoodSample ws, vec3 q, float year, float lw, float ringFade, float oil,
    inout vec3 col, inout float rough, inout float height) {
  vec3 nq = normalize(wg_sliceDir(vWoodNormal));
  float ay = abs(nq.y);
  // Ring order: latewood first, whole years jittered; a plain crossfade once rings are sub-pixel.
  float key = mix(0.5, 0.65 * (1.0 - lw) + 0.35 * wg_hash11(year * 2.17 + uSeed * 5.0), ringFade);

  // End grain: the scan's pith on the log axis, only inside the scan's bark.
  vec2 uvE = uScanEndPith + q.xz / uScanEndMetres;
  float edge = 1.0 - smoothstep(0.92, 1.0, length(q.xz) / uScanEndRadius);
  float wE = smoothstep(uScanEndFacing.x, uScanEndFacing.y, ay) * edge * uScanMix;

  // Long grain: fibres (scan U) along the log axis, scan V across the face.
  vec3 t = cross(nq, vec3(0.0, 1.0, 0.0));
  float tl = length(t);
  t = tl > 1e-4 ? t / tl : vec3(1.0, 0.0, 0.0);
  vec2 uvF = vec2(q.y, dot(q, t)) / uScanFlatMetres;
  float wF = (1.0 - smoothstep(uScanFlatFacing.x, uScanFlatFacing.y, ay)) * uScanMix;

  float vE = wg_reveal(wE, key, uScanSoft);
  float vF = wg_reveal(wF, key, uScanSoft) * (1.0 - vE);

  vec3 dE = texture2D(uScanEndData, uvE).rgb;
  vec3 dF = texture2D(uScanFlatData, uvF).rgb;
  // Magnified (macro), a scan is only a blur: its colour hands over to the procedural rings,
  // keeping the scan's tone (its light and dark mottling) on top; its relief goes flat.
  float mE = wg_scanMagnify(uvE);
  float mF = wg_scanMagnify(uvF);
  vec3 proc = col;
  vec3 cE = texture2D(uScanEndColour, uvE).rgb * uScanEndTint;
  vec3 cF = texture2D(uScanFlatColour, uvF).rgb * uScanFlatTint;
  const vec3 LUM = vec3(0.2126, 0.7152, 0.0722);
  vec3 tE = proc * clamp(dot(cE, LUM) / uScanLum, uScanToneRange.x, uScanToneRange.y);
  vec3 tF = proc * clamp(dot(cF, LUM) / uScanLum, uScanToneRange.x, uScanToneRange.y);
  col = mix(col, mix(cE, tE, mE), vE);
  col = mix(col, mix(cF, tF, mF), vF);
  rough = mix(rough, mix(dE.b, uRoughnessOiled, oil), vE);
  rough = mix(rough, mix(dF.b, uRoughnessOiled, oil), vF);
  float relief = vE * (1.0 - mE) + vF * (1.0 - mF);
  height *= mix(1.0, uScanReliefKept, relief);

  // A real photo on the top face (the dive's flat board on the hero plank), in ring order. It
  // carries its own relief and light, so the procedural relief and the scans' normals step back.
  if (uScanDecalMix > 0.0) {
    vec2 uvD = vec2(
      dot(uScanDecalMap0.xy, vWoodObj.xz) + uScanDecalMap0.z,
      dot(uScanDecalMap1.xy, vWoodObj.xz) + uScanDecalMap1.z
    );
    // Mirror-repeated, so the photo covers the whole top face with no patch edge (it spans the
    // plank's width; mirroring along the fibres keeps them continuous).
    uvD = 1.0 - abs(1.0 - mod(uvD, 2.0));
    float onTop = 1.0 - smoothstep(0.0005, 0.002, abs(vWoodObj.y));
    float vD = wg_reveal(uScanDecalMix * onTop, key, uScanSoft);
    vec3 cD = texture2D(uScanDecal, vec2(uvD.x, 1.0 - uvD.y)).rgb * uScanDecalTint;
    col = mix(col, cD, vD);
    rough = mix(rough, mix(uRoughnessDry, uRoughnessOiled, oil), vD);
    height *= 1.0 - vD;
    vE *= 1.0 - vD;
    vF *= 1.0 - vD;
    relief *= 1.0 - vD;
  }

  // One real board photographed dry and oiled, over the table top: the oil mask picks between
  // the two photographs, so where the cloth has been the wood is a photo of oiled wood.
  if (uTopPairMix > 0.0) {
    float onTop = 1.0 - smoothstep(0.0005, 0.002, abs(vWoodObj.y));
    vec2 uvT = vWoodUv * uTopSize / uTopPhotoMetres;
    uvT = 1.0 - abs(1.0 - mod(uvT, 2.0));
    uvT.y = 1.0 - uvT.y;
    vec3 dry = texture2D(uTopDry, uvT).rgb;
    vec3 wet = texture2D(uTopOiled, uvT).rgb;
    float vT = uTopPairMix * onTop;
    wg_topPair = vT;
    col = mix(col, mix(dry, wet, oil), vT);
    rough = mix(rough, mix(uRoughnessDry, uRoughnessOiled, oil), vT);
    height *= 1.0 - vT;
    vE *= 1.0 - vT;
    vF *= 1.0 - vT;
    relief *= 1.0 - vT;
  }

  ws.uvEnd = uvE;
  ws.uvFlat = uvF;
  ws.nEnd = vec3(mix(dE.xy, vec2(0.5), mE), dE.b);
  ws.nFlat = vec3(mix(dF.xy, vec2(0.5), mF), dF.b);
  ws.cover = relief;
  ws.vEnd = vE;
  ws.vFlat = vF;
}
`;
