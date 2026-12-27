/**
 * Where the city model sits and how the camera rises into it. Pure (no three.js), unit-tested.
 *
 * The walk ends in the last room. The map is laid out so that room's framing point (staging.ts)
 * lies exactly under it, on the showroom floor plane, and the camera frames all the rooms'
 * framing points as it rises: the choreography never depends on how many showrooms the client
 * has. Only real showrooms with a known location (mappedBranches) glow on the map. The rise
 * keyframes are generated here and joined in by cameraPathStore (like the showroom walk).
 */
import { mappedBranches, type MappedBranch } from '@/content/branches';
import type { StagingRoom } from '@/content/schemas';
import { stagingRooms } from '@/content/staging';
import { SHOWROOM } from '@/scenes/showroom/config';
import { FLOOR_Y, ROOMS, type RoomPlan, type Vec3 } from '@/scenes/showroom/layout';
import { GRAIN_SURFACE, PORTRAIT_FIT, type CameraKeyframe } from '@/story/timeline';
import { CITY } from './config';
import { toMap, type MapFrame } from './project';

const world = (v: readonly number[]): Vec3 => [
  v[0]! + GRAIN_SURFACE[0],
  v[1]! + GRAIN_SURFACE[1],
  v[2]! + GRAIN_SURFACE[2],
];

/** The map's ground height (world): the showroom floor. */
export const GROUND_Y = FLOOR_Y + GRAIN_SURFACE[1];
/** The ceiling of the rooms (world). */
export const CEILING_Y = GROUND_Y + SHOWROOM.room.height;

export interface CityPlan {
  frame: MapFrame;
  /** Each real showroom at its lat/lng, on the map (world x, y, z). */
  markers: { branch: MappedBranch; p: Vec3 }[];
  /** The points the camera keeps in view as it rises (world x, y, z): the staging rooms'. */
  framing: Vec3[];
  /** Centre and half extents (x, z) of the framing points. */
  centre: Vec3;
  half: [number, number];
  /** The last room (the camera rises out of it). */
  room: RoomPlan;
}

export function buildCity(
  rooms: readonly RoomPlan[] = ROOMS,
  branches: readonly MappedBranch[] = mappedBranches,
  framing: readonly StagingRoom[] = stagingRooms,
): CityPlan {
  const room = rooms.at(-1)!;
  const c = world(room.centre);
  const frame: MapFrame = {
    origin: room.set.coordinates,
    anchor: [c[0], c[2]],
    scale: CITY.map.scale,
  };
  const markers = branches.map((branch) => {
    const [x, z] = toMap(branch.coordinates, frame);
    return { branch, p: [x, GROUND_Y, z] as Vec3 };
  });
  const frameAt = framing.map((f) => toMap(f.coordinates, frame));
  const xs = frameAt.map((m) => m[0]);
  const zs = frameAt.map((m) => m[1]);
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const z0 = Math.min(...zs);
  const z1 = Math.max(...zs);
  return {
    frame,
    markers,
    framing: frameAt.map(([x, z]) => [x, GROUND_Y, z] as Vec3),
    centre: [(x0 + x1) / 2, GROUND_Y, (z0 + z1) / 2],
    half: [(x1 - x0) / 2, (z1 - z0) / 2],
    room,
  };
}

export const CITY_PLAN: CityPlan = buildCity();

/** Is every marker inside the view (with `margin` units around each) from this eye? */
export function framesMarkers(
  plan: CityPlan,
  eye: Vec3,
  fov: number,
  aspect: number,
  margin: number,
  /** Share of the screen height at the bottom that must stay free of markers. */
  bottomClear = 0,
): boolean {
  // Camera basis looking at the plan centre (no roll).
  const f = [plan.centre[0] - eye[0], plan.centre[1] - eye[1], plan.centre[2] - eye[2]];
  const fl = Math.hypot(f[0]!, f[1]!, f[2]!);
  const fw = f.map((v) => v / fl);
  const rl = Math.hypot(fw[2]!, fw[0]!);
  const right = [-fw[2]! / rl, 0, fw[0]! / rl];
  const up = [
    right[1]! * fw[2]! - right[2]! * fw[1]!,
    right[2]! * fw[0]! - right[0]! * fw[2]!,
    right[0]! * fw[1]! - right[1]! * fw[0]!,
  ];
  const tv = Math.tan(((fov / 2) * Math.PI) / 180);
  const th = tv * aspect;
  return plan.framing.every((p) => {
    const d = [p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]];
    const z = d[0]! * fw[0]! + d[1]! * fw[1]! + d[2]! * fw[2]!;
    const x = d[0]! * right[0]! + d[2]! * right[2]!;
    const y = d[0]! * up[0]! + d[1]! * up[1]! + d[2]! * up[2]!;
    const bottom = -tv + 2 * tv * bottomClear;
    return (
      z > margin &&
      Math.abs(x) + margin <= z * th &&
      y - margin >= z * bottom &&
      y + margin <= z * tv
    );
  });
}

/** The closing overview's eye: south of the centre at the configured pitch, backed off step by
 *  step until every marker is framed on a wide screen (PORTRAIT_FIT.wideAspect). */
export function overviewPosition(plan: CityPlan): Vec3 {
  const o = CITY.rise.overview;
  const eyeAt = (dist: number): Vec3 => [
    plan.centre[0],
    GROUND_Y + dist * Math.sin(o.pitch),
    plan.centre[2] + dist * Math.cos(o.pitch),
  ];
  let dist = Math.max(plan.half[0], plan.half[1]);
  while (
    !framesMarkers(plan, eyeAt(dist), o.fov, PORTRAIT_FIT.wideAspect, o.margin, o.bottomClear)
  ) {
    dist *= o.step;
  }
  return eyeAt(dist);
}

/**
 * The rise: from the last room's view, look up and climb through the ceiling (the white-out hides
 * the change of world), then rise higher and higher toward the closing overview, which frames
 * every branch from the south.
 */
export function cityKeyframes(plan: CityPlan = CITY_PLAN): CameraKeyframe[] {
  const r = CITY.rise;
  const view = plan.room.view;
  const eye = world(view.position);
  const roomCentre = world(plan.room.centre);
  const key = (at: number, position: Vec3, lookAt: Vec3, fov: number): CameraKeyframe => ({
    chapter: 'city',
    at,
    position,
    lookAt,
    fov,
    roll: 0,
  });
  // Toward the map's centre on the ground, as a unit (x, z) direction from the room.
  const dx = plan.centre[0] - roomCentre[0];
  const dz = plan.centre[2] - roomCentre[2];
  const dl = Math.hypot(dx, dz) || 1;
  const ux = dx / dl;
  const uz = dz / dl;

  // Closing overview: the camera stands south of the centre and looks down at it, just far
  // enough for every marker (plus margin) to sit inside the lens at the design aspect.
  const o = r.overview;
  const overview = key(1, overviewPosition(plan), plan.centre, o.fov);

  const mid: Vec3 = [(eye[0] + roomCentre[0]) / 2, CEILING_Y, (eye[2] + roomCentre[2]) / 2];
  const out: CameraKeyframe[] = [
    // Still in the room: the camera tips its gaze up toward the ceiling and begins to lift.
    key(
      r.start,
      [eye[0], eye[1] + 0.25, eye[2]],
      [roomCentre[0], eye[1] + r.look, roomCentre[2]],
      view.fov,
    ),
    // Through the ceiling.
    key(r.cross, mid, [roomCentre[0] + ux * 2, CEILING_Y + 0.6, roomCentre[2] + uz * 2], view.fov),
    // Above the roof: the city opens up below; the room is now its own glowing point.
    key(
      r.above.at,
      [roomCentre[0], CEILING_Y + r.above.height, roomCentre[2] + r.above.back],
      [roomCentre[0] + ux * r.above.ahead, GROUND_Y, roomCentre[2] + uz * r.above.ahead],
      (view.fov + o.fov) / 2,
    ),
  ];
  // Climbing: higher and further back, the gaze drifting from the room toward the centre.
  for (const c of r.climb) {
    const t = (c.at - r.above.at) / (1 - r.above.at);
    const lx = roomCentre[0] + (plan.centre[0] - roomCentre[0]) * t * t;
    const lz = roomCentre[2] + (plan.centre[2] - roomCentre[2]) * t * t;
    const back = c.height / Math.tan(c.pitch);
    out.push(key(c.at, [lx, GROUND_Y + c.height, lz + back], [lx, GROUND_Y, lz], o.fov));
  }
  out.push(overview);
  return out;
}

/** Bisection steps for overviewAspect (plenty for 1e-6 precision). */
const ASPECT_STEPS = 32;

/** The narrowest screen aspect at which a view from `eye` still frames every marker. */
export function overviewAspect(plan: CityPlan, eye: Vec3, fov: number): number {
  const o = CITY.rise.overview;
  let lo = 0.05;
  let hi = 8;
  for (let i = 0; i < ASPECT_STEPS; i++) {
    const mid = (lo + hi) / 2;
    if (framesMarkers(plan, eye, fov, mid, o.margin, o.bottomClear)) hi = mid;
    else lo = mid;
  }
  return hi;
}

/** Below this aspect the portrait fit widens the closing overview (CameraRig, PORTRAIT_FIT). */
export const CITY_OVERVIEW_ASPECT = overviewAspect(
  CITY_PLAN,
  overviewPosition(CITY_PLAN),
  CITY.rise.overview.fov,
);
