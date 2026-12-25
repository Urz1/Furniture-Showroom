/**
 * Pure helpers of the forest plate: how far along the filmed walk a scroll position is, and the
 * camera pitch the trunk still is measured from. Built once from the story camera path.
 */
import { Vector3 } from 'three';
import { buildCameraPath, createPose, sampleCameraPath } from '@/story/cameraPath';
import { rangeProgress } from '@/story/chapters';
import { CAMERA_KEYFRAMES, PLATE_TIMING } from '@/story/timeline';
import { PLATES } from './config';

const path = buildCameraPath(CAMERA_KEYFRAMES);

/**
 * Share of the walk's distance covered at each progress sample (PLATE_TIMING.walk): the filmed
 * walk is a steady pace, so the frame index follows distance and the footage slows exactly where
 * the camera path does.
 */
function walkTable(): Float32Array {
  const n = PLATES.walk.pathSamples;
  const pose = createPose();
  const prev = new Vector3();
  const out = new Float32Array(n + 1);
  const { start, end } = PLATE_TIMING.walk;
  let total = 0;
  for (let i = 0; i <= n; i++) {
    sampleCameraPath(path, start + ((end - start) * i) / n, pose);
    if (i > 0) total += pose.position.distanceTo(prev);
    out[i] = total;
    prev.copy(pose.position);
  }
  for (let i = 0; i <= n; i++) out[i] = total > 0 ? out[i]! / total : i / n;
  return out;
}
const WALK = walkTable();

/** Share of the walk (0..1) at story progress p. */
export function walkShare(p: number): number {
  const n = PLATES.walk.pathSamples;
  const t = rangeProgress(p, PLATE_TIMING.walk) * n;
  const i = Math.min(Math.floor(t), n - 1);
  return WALK[i]! + (WALK[i + 1]! - WALK[i]!) * (t - i);
}

/** Camera pitch (radians) when the trunk starts giving way: the still's tilt pan starts here. */
export const CUT_PITCH = (() => {
  const pose = createPose();
  sampleCameraPath(path, PLATE_TIMING.cut.start, pose);
  const d = pose.lookAt.clone().sub(pose.position).normalize();
  return Math.asin(d.y);
})();
