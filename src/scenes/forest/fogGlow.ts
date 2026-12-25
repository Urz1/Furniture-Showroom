/**
 * Directional fog for the forest: fog brightens toward the low sun (in-scattering), using the
 * same formula as the sky dome, so fogged trunks, floor and sky meet with no visible seam.
 * The forest's own materials swap three's fog chunk for this one; uniforms are shared objects
 * updated once per frame by SkyGlow.
 */
import { Color, SRGBColorSpace, Vector3 } from 'three';
import { FOREST } from './config';

/**
 * three mixes fog in output (sRGB) space, after tone mapping, with the fog colour converted to
 * sRGB. Every colour the forest's fog maths and custom shaders output must be in that same space,
 * or fully fogged geometry and the sky stop matching.
 */
export function toOutputColour(source: Color, target: Color = new Color()): Color {
  source.getRGB(target, SRGBColorSpace);
  return target;
}

export const fogGlowUniforms = {
  /** Sun direction in view space (updated per frame). */
  uSunView: { value: new Vector3(0, 0, -1) },
  uGlowColour: { value: toOutputColour(new Color(FOREST.light.glowColour)) },
  uGlowStrength: { value: FOREST.light.glowStrength[0] as number },
  uGlowPower: { value: FOREST.light.glowPower as number },
  /** World up in view space and camera height, to recover each fragment's world height. */
  uViewUp: { value: new Vector3(0, 1, 0) },
  uCamY: { value: 1.6 },
  uGroundFog: { value: FOREST.light.groundFog as number },
  uGroundFogHeight: { value: FOREST.light.groundFogHeight as number },
};

export const fogGlowParsGlsl = /* glsl */ `
uniform vec3 uSunView;
uniform vec3 uGlowColour;
uniform float uGlowStrength;
uniform float uGlowPower;
uniform vec3 uViewUp;
uniform float uCamY;
uniform float uGroundFog;
uniform float uGroundFogHeight;
/** Extra optical depth from low ground mist, thickest at the floor, thinning with height. */
float fr_groundFog(vec3 viewPos) {
  float y = uCamY + dot(viewPos, uViewUp);
  return length(viewPos) * uGroundFog * exp(-max(y, 0.0) / uGroundFogHeight);
}
vec3 fr_fogColour(vec3 baseFog, vec3 viewPos) {
  float sun = pow(max(dot(normalize(viewPos), uSunView), 0.0), uGlowPower);
  return baseFog + uGlowColour * uGlowStrength * sun;
}
`;

/** Replacement for three's fog_fragment chunk; viewPos is the fragment's view-space position. */
export function fogGlowFragment(viewPos: string): string {
  return /* glsl */ `
#ifdef USE_FOG
  #ifdef FOG_EXP2
    float fogFactor = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth - fr_groundFog(${viewPos}));
  #else
    float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
  #endif
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fr_fogColour(fogColor, ${viewPos}), fogFactor);
#endif
`;
}

/** Patches a compiled-shader object in onBeforeCompile (fragment must have <common> and <fog_fragment>). */
export function applyFogGlow(
  shader: { uniforms: Record<string, unknown>; fragmentShader: string },
  viewPos: string,
): void {
  Object.assign(shader.uniforms, fogGlowUniforms);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\n${fogGlowParsGlsl}`)
    .replace('#include <fog_fragment>', fogGlowFragment(viewPos));
}
