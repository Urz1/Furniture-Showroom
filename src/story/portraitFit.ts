/**
 * Widening a shot for screens narrower than it was designed for (PORTRAIT_FIT in timeline.ts).
 * Pure, unit-tested (portraitFit.test.ts).
 */
const RAD = Math.PI / 180;

/**
 * For a vertical fov designed at `designAspect`, returns the fov to use at `aspect` and how much
 * further (a factor >= 1 on the distance to the look-at point) the camera must stand so the
 * horizontal view is the same as at the design aspect. `weight` 0..1 blends it in.
 */
export function portraitFit(
  fov: number,
  aspect: number,
  designAspect: number,
  maxFov: number,
  weight: number,
  out: { fov: number; distance: number },
): { fov: number; distance: number } {
  out.fov = fov;
  out.distance = 1;
  if (aspect >= designAspect || weight <= 0) return out;
  const t = Math.tan((fov / 2) * RAD);
  // The vertical half-angle tangent that gives the design's horizontal view at this aspect.
  const need = (t * designAspect) / aspect;
  const cap = Math.tan((Math.max(fov, maxFov) / 2) * RAD);
  const lens = Math.min(need, cap);
  const fitFov = (2 * Math.atan(lens)) / RAD;
  // What the lens cannot widen, distance makes up (same angle subtends need/lens times more).
  const fitDistance = need / lens;
  out.fov = fov + (fitFov - fov) * weight;
  out.distance = 1 + (fitDistance - 1) * weight;
  return out;
}
