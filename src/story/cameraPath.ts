/**
 * Camera path sampling. Pure functions over three.js math (no renderer), unit-tested.
 *
 * Keyframes have explicit progress values (`at`). A CatmullRomCurve3's getPoint(u) hits point i at
 * u = i / (n - 1), so we map progress to u piecewise: each keyframe is hit exactly at its `at`.
 */
import { CatmullRomCurve3, Vector3 } from 'three';
import { clamp01 } from './chapters';
import type { CameraKeyframe, Vec3 } from './timeline';

export interface CameraPath {
  ats: number[];
  position: CatmullRomCurve3;
  lookAt: CatmullRomCurve3;
  fov: number[];
  roll: number[];
}

export interface CameraPose {
  position: Vector3;
  lookAt: Vector3;
  fov: number;
  roll: number;
}

const toVec = (v: Vec3) => new Vector3(v[0], v[1], v[2]);

export function makeCurve(points: readonly Vec3[]): CatmullRomCurve3 {
  return new CatmullRomCurve3(points.map(toVec), false, 'centripetal');
}

export function buildCameraPath(keyframes: readonly CameraKeyframe[]): CameraPath {
  if (keyframes.length < 2) throw new Error('Camera path needs at least 2 keyframes');
  for (let i = 1; i < keyframes.length; i++) {
    if (keyframes[i]!.at <= keyframes[i - 1]!.at) {
      throw new Error(`Camera keyframes must be strictly ascending by "at" (index ${i})`);
    }
  }
  return {
    ats: keyframes.map((k) => k.at),
    position: makeCurve(keyframes.map((k) => k.position)),
    lookAt: makeCurve(keyframes.map((k) => k.lookAt)),
    fov: keyframes.map((k) => k.fov),
    roll: keyframes.map((k) => k.roll),
  };
}

/** Segment index i and local t such that progress p lies between ats[i] and ats[i+1]. */
export function segmentAt(ats: readonly number[], p: number): { i: number; t: number } {
  const n = ats.length;
  if (p <= ats[0]!) return { i: 0, t: 0 };
  if (p >= ats[n - 1]!) return { i: n - 2, t: 1 };
  let lo = 0;
  let hi = n - 2;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (ats[mid]! <= p) lo = mid;
    else hi = mid - 1;
  }
  const a = ats[lo]!;
  const b = ats[lo + 1]!;
  return { i: lo, t: (p - a) / (b - a) };
}

/** Progress (0..1) to Catmull-Rom curve parameter u (0..1). Monotonic, exact at keyframes. */
export function progressToU(ats: readonly number[], p: number): number {
  const { i, t } = segmentAt(ats, clamp01(p));
  return (i + t) / (ats.length - 1);
}

/** Uniform Catmull-Rom on scalars, matching the vector curve's segment layout. */
export function catmullRomScalar(values: readonly number[], i: number, t: number): number {
  const n = values.length;
  const p0 = values[Math.max(i - 1, 0)]!;
  const p1 = values[i]!;
  const p2 = values[Math.min(i + 1, n - 1)]!;
  const p3 = values[Math.min(i + 2, n - 1)]!;
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

/** Samples the path at progress p into `out` (no allocation). */
export function sampleCameraPath(path: CameraPath, p: number, out: CameraPose): CameraPose {
  const x = clamp01(p);
  const { i, t } = segmentAt(path.ats, x);
  const u = (i + t) / (path.ats.length - 1);
  path.position.getPoint(u, out.position);
  path.lookAt.getPoint(u, out.lookAt);
  out.fov = catmullRomScalar(path.fov, i, t);
  out.roll = catmullRomScalar(path.roll, i, t);
  return out;
}

export function createPose(): CameraPose {
  return { position: new Vector3(), lookAt: new Vector3(), fov: 45, roll: 0 };
}
