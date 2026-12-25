/** GLSL helpers shared by the forest's bark and floor shaders. */
export { noiseGlsl } from '@/three/materials/woodGrain/glsl/noise.glsl';

/**
 * Bump-maps a normal from a scalar height using screen-space derivatives (the method of three's
 * perturbNormalArb), so no extra noise samples are needed. Height is in world metres.
 */
export const perturbNormalGlsl = /* glsl */ `
vec3 fr_perturbNormal(vec3 surfPos, vec3 surfNorm, float h, float faceDir) {
  vec3 sx = dFdx(surfPos);
  vec3 sy = dFdy(surfPos);
  vec2 dh = vec2(dFdx(h), dFdy(h));
  vec3 r1 = cross(sy, surfNorm);
  vec3 r2 = cross(surfNorm, sx);
  float det = dot(sx, r1) * faceDir;
  vec3 grad = sign(det) * (dh.x * r1 + dh.y * r2);
  return normalize(abs(det) * surfNorm - grad);
}
`;
