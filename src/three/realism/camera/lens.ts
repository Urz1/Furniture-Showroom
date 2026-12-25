/**
 * Thin-lens physics for depth of field: the same formula runs here (tests, CPU) and in the DoF
 * shader (post/dof.ts, cocGlsl). Distances in metres, sensor sizes in mm.
 */
import type { PerspectiveCamera } from 'three';
import { LENS } from '../config';

/** Circle of confusion on the sensor (mm) for a point at depth d (m), lens focused at s (m). */
export function cocMm(focalMm: number, fStop: number, focusM: number, depthM: number): number {
  const f = focalMm;
  const s = Math.max(focusM * 1000, f * 1.001);
  const d = Math.max(depthM * 1000, 1e-3);
  return ((f * f) / fStop) * (Math.abs(d - s) / (d * (s - f)));
}

/** Circle of confusion in pixels for a view `viewHeightPx` tall on a sensor `filmHeightMm` tall. */
export function cocPx(
  focalMm: number,
  fStop: number,
  focusM: number,
  depthM: number,
  filmHeightMm: number,
  viewHeightPx: number,
): number {
  return (cocMm(focalMm, fStop, focusM, depthM) / filmHeightMm) * viewHeightPx;
}

/** The shared camera body: full-frame sensor, so camera.getFocalLength() reads in real mm. */
export function applyLens(camera: PerspectiveCamera): void {
  if (camera.filmGauge === LENS.filmGauge) return;
  camera.filmGauge = LENS.filmGauge;
  camera.updateProjectionMatrix();
}

/** Aperture for a camera: userData.fStop if set, else the shared default. */
export function fStopOf(camera: PerspectiveCamera): number {
  const v = (camera.userData as { fStop?: unknown }).fStop;
  return typeof v === 'number' && v > 0 ? v : LENS.fStop;
}

/** GLSL twin of cocPx. lens = (focal mm, f-stop, focus m, film height mm). */
export const cocGlsl = /* glsl */ `
float rz_cocPx(vec4 lens, float depthM, float viewHeightPx) {
  float f = lens.x;
  float s = max(lens.z * 1000.0, f * 1.001);
  float d = max(depthM * 1000.0, 1e-3);
  float c = (f * f / lens.y) * (abs(d - s) / (d * (s - f)));
  return c / lens.w * viewHeightPx;
}
`;
