/**
 * The story state: one plain mutable object, never React state. The scroll engine and the master
 * GSAP timeline write into it; the R3F render loop and the overlay ticker read it every frame.
 */
import { Vector3 } from 'three';
import { BEATS, CAMERA_OVERRIDES, CHAPTERS, type BeatId, type ChapterId } from './timeline';

export interface StoryState {
  /** False until the scroll engine has read the real scroll position. */
  ready: boolean;
  /** Smoothed scroll progress 0..1. */
  progress: number;
  chapterIndex: number;
  chapterId: ChapterId;
  /** 0..1 within the current chapter. */
  chapterProgress: number;
  /** Each beat 0..1 over its range in timeline.ts BEATS. */
  beats: Record<BeatId, number>;
  /** Current blend weight of each camera override (0..1). */
  overrides: Record<string, number>;
  /** Per-scene values tweened by the master timeline. */
  scenes: {
    /** Stage 4 dive, each 0..1 over its GRAIN_TIMING range (linear; the grain scene eases). */
    grain: {
      fell: number;
      dof: number;
      slice: number;
      drift: number;
      forestDim: number;
      macroLight: number;
      warmth: number;
      workshopLight: number;
    };
    workshop: { saw: number; explode: number; oil: number };
    showroom: { walk: number };
    city: { rise: number };
  };
  camera: {
    /** Target pose sampled from the path (+ overrides) this frame. */
    target: { position: Vector3; lookAt: Vector3; fov: number; roll: number };
    /** Actual camera position after damping (read by tests and the debug panel). */
    position: Vector3;
    lookAt: Vector3;
    /** True when the camera has reached its target. */
    settled: boolean;
    /** How much further back the portrait fit stands the camera this frame (1 = not at all).
     *  Fog thins by the same factor, so a tall phone sees the same air as a wide screen. */
    fitDistance: number;
  };
  /** When true, the rig jumps straight to the target on the next frame (reload, skip). */
  snapCamera: boolean;
  /** Inspect mode (showroom): written by the Inspector, read by the camera rig and the light.
   *  `weight` blends the camera from the path to the inspect view (and dims the room). */
  inspect: {
    weight: number;
    position: Vector3;
    lookAt: Vector3;
    fov: number;
    /** Lifted piece's centre (world) and the height of its top above that centre (spot aim). */
    focus: Vector3;
    top: number;
    /** Soft rim light weight 0..1 (hover or lifted), the piece it rims (centre, world) and the
     *  height of that piece's top above its centre. */
    rim: number;
    rimAt: Vector3;
    rimTop: number;
  };
}

function zeroBeats(): Record<BeatId, number> {
  const beats = {} as Record<BeatId, number>;
  for (const id of Object.keys(BEATS) as BeatId[]) beats[id] = 0;
  return beats;
}

export const storyState: StoryState = {
  ready: false,
  progress: 0,
  chapterIndex: 0,
  chapterId: CHAPTERS[0]!.id,
  chapterProgress: 0,
  beats: zeroBeats(),
  overrides: Object.fromEntries(CAMERA_OVERRIDES.map((o) => [o.id, 0])),
  scenes: {
    grain: {
      fell: 0,
      dof: 0,
      slice: 0,
      drift: 0,
      forestDim: 0,
      macroLight: 0,
      warmth: 0,
      workshopLight: 0,
    },
    workshop: { saw: 0, explode: 0, oil: 0 },
    showroom: { walk: 0 },
    city: { rise: 0 },
  },
  camera: {
    target: { position: new Vector3(), lookAt: new Vector3(), fov: 45, roll: 0 },
    position: new Vector3(),
    lookAt: new Vector3(),
    settled: false,
    fitDistance: 1,
  },
  snapCamera: true,
  inspect: {
    weight: 0,
    position: new Vector3(),
    lookAt: new Vector3(),
    fov: 38,
    focus: new Vector3(),
    top: 0,
    rim: 0,
    rimAt: new Vector3(),
    rimTop: 0,
  },
};
