/**
 * Live camera path. Starts from timeline.ts plus the showroom walk (generated from the rooms, one
 * per branch) and can be edited at runtime by the debug panel; the rig checks `version` each frame
 * (a number compare, no allocation) and picks up the rebuilt path.
 */
import { CITY_OVERVIEW_ASPECT, cityKeyframes } from '@/scenes/city/frame';
import { roomWalkKeyframes } from '@/scenes/showroom/walk';
import { buildCameraPath, makeCurve, type CameraPath } from './cameraPath';
import { CAMERA_KEYFRAMES, CAMERA_OVERRIDES, type CameraKeyframe } from './timeline';
import type { CatmullRomCurve3 } from 'three';

/** The whole story's keyframes: timeline.ts with the room walk and the city rise joined in. */
export function storyKeyframes(): CameraKeyframe[] {
  return [...CAMERA_KEYFRAMES, ...roomWalkKeyframes(), ...cityKeyframes()].sort(
    (a, b) => a.at - b.at,
  );
}

export const liveKeyframes: CameraKeyframe[] = storyKeyframes().map((k) => ({
  ...k,
  position: [...k.position],
  lookAt: [...k.lookAt],
}));

export const cameraPathStore = {
  version: 0,
  /** Narrowest aspect the closing overview frames every branch at (portrait fit, CameraRig). */
  fitAspect: CITY_OVERVIEW_ASPECT,
  path: buildCameraPath(liveKeyframes) as CameraPath,
  /** Track overrides' own curves, built once. */
  tracks: Object.fromEntries(
    CAMERA_OVERRIDES.flatMap((o) =>
      o.kind === 'track'
        ? [[o.id, { position: makeCurve(o.positions), lookAt: makeCurve(o.lookAts) }]]
        : [],
    ),
  ) as Record<string, { position: CatmullRomCurve3; lookAt: CatmullRomCurve3 }>,
  rebuild(): void {
    this.path = buildCameraPath(liveKeyframes);
    this.version += 1;
  },
};

const r = (n: number) => Math.round(n * 1000) / 1000;
const v = (a: readonly number[]) => `[${a.map(r).join(', ')}]`;

/** Formats keyframes as TypeScript ready to paste into CAMERA_KEYFRAMES. */
export function keyframesToTs(keyframes: readonly CameraKeyframe[]): string {
  return keyframes
    .map(
      (k) =>
        `  { chapter: '${k.chapter}', at: ${r(k.at)}, position: ${v(k.position)}, lookAt: ${v(k.lookAt)}, fov: ${r(k.fov)}, roll: ${r(k.roll)} },`,
    )
    .join('\n');
}
