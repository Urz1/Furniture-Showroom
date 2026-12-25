/**
 * CPU mirror of the core grain maths in glsl/grain.glsl.ts (slice, radius, ring profile), without
 * noise. Used by unit tests to pin the geometry; keep in sync with the shader.
 */
export type V3 = [number, number, number];

export function slice(p: V3, sliceRotation: number, sliceOffset: number): V3 {
  const th = sliceRotation * (Math.PI / 2);
  const c = Math.cos(th);
  const s = Math.sin(th);
  return [p[0], c * p[1] - s * p[2], s * p[1] + c * p[2] + sliceOffset];
}

/** Distance from the trunk axis (wood-space Y), with taper; no wobble. */
export function radius(q: V3, taper = 0): number {
  return Math.hypot(q[0], q[2]) * (1 + taper * q[1]);
}

function smoothstep(a: number, b: number, x: number): number {
  const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
}

/** Latewood amount at position t (0..1) within one year. Rises gradually, resets sharply. */
export function latewoodProfile(t: number, latewoodWidth: number, edgeSoftness: number): number {
  return smoothstep(1 - latewoodWidth, 1 - edgeSoftness * latewoodWidth, t);
}

export function ringCoordinate(r: number, ringDensity: number): { year: number; t: number } {
  const x = r * ringDensity;
  return { year: Math.floor(x), t: x - Math.floor(x) };
}
