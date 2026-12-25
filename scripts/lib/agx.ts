/**
 * three.js r182 AgXToneMapping, ported 1:1 from
 * node_modules/three/src/renderers/shaders/ShaderChunk/tonemapping_pars_fragment.glsl.js
 * (GLSL mat3(a, b, c) takes columns). Linear sRGB in, display-linear sRGB out (0..1); encode
 * with linearToSrgb for the stored value. Used to bake splat colours through the same camera
 * curve the meshes get, so both read as one camera.
 */
type V3 = [number, number, number];
type M3 = [V3, V3, V3]; // columns

const mul = (m: M3, v: V3): V3 => [
  m[0][0] * v[0] + m[1][0] * v[1] + m[2][0] * v[2],
  m[0][1] * v[0] + m[1][1] * v[1] + m[2][1] * v[2],
  m[0][2] * v[0] + m[1][2] * v[1] + m[2][2] * v[2],
];

const SRGB_TO_REC2020: M3 = [
  [0.6274, 0.0691, 0.0164],
  [0.3293, 0.9195, 0.088],
  [0.0433, 0.0113, 0.8956],
];
const REC2020_TO_SRGB: M3 = [
  [1.6605, -0.1246, -0.0182],
  [-0.5876, 1.1329, -0.1006],
  [-0.0728, -0.0083, 1.1187],
];
const INSET: M3 = [
  [0.856627153315983, 0.137318972929847, 0.11189821299995],
  [0.0951212405381588, 0.761241990602591, 0.0767994186031903],
  [0.0482516061458583, 0.101439036467562, 0.811302368396859],
];
const OUTSET: M3 = [
  [1.1271005818144368, -0.1413297634984383, -0.14132976349843826],
  [-0.11060664309660323, 1.157823702216272, -0.11060664309660294],
  [-0.016493938717834573, -0.016493938717834257, 1.2519364065950405],
];
const MIN_EV = -12.47393;
const MAX_EV = 4.026069;

const contrast = (x: number) => {
  const x2 = x * x;
  const x4 = x2 * x2;
  return (
    15.5 * x4 * x2 -
    40.14 * x4 * x +
    31.96 * x4 -
    6.868 * x2 * x +
    0.4298 * x2 +
    0.1191 * x -
    0.00232
  );
};
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

export function agx(rgb: readonly number[], exposure = 1): V3 {
  let c: V3 = [rgb[0]! * exposure, rgb[1]! * exposure, rgb[2]! * exposure];
  c = mul(INSET, mul(SRGB_TO_REC2020, c));
  c = c.map((v) =>
    contrast(clamp01((Math.log2(Math.max(v, 1e-10)) - MIN_EV) / (MAX_EV - MIN_EV))),
  ) as V3;
  c = mul(OUTSET, c);
  c = c.map((v) => Math.max(0, v) ** 2.2) as V3;
  return mul(REC2020_TO_SRGB, c).map(clamp01) as V3;
}

export const srgbToLinear = (c: number) =>
  c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
export const linearToSrgb = (c: number) =>
  c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055;
