/**
 * The showroom walk (Stage 8), generated from the room plans: one stop per room where the camera
 * holds on the room's best view, and a pass through the doorway between each pair of rooms.
 * Pure data, unit-tested (including that the camera never comes near a wall except through a
 * doorway). Timing lives in timeline.ts (ROOM_WALK), places in config.ts (SHOWROOM.walk/door).
 */
import { GRAIN_SURFACE, ROOM_WALK, type CameraKeyframe, type Vec3 } from '@/story/timeline';
import { SHOWROOM } from './config';
import { FLOOR_Y, ROOMS, type CameraView, type RoomPlan } from './layout';

const w = SHOWROOM.walk;
const T = SHOWROOM.room.wallThickness;

const world = (v: readonly number[]): Vec3 => [
  v[0]! + GRAIN_SURFACE[0],
  v[1]! + GRAIN_SURFACE[1],
  v[2]! + GRAIN_SURFACE[2],
];

/** Progress of each room's stop: spread evenly over [firstStop, lastStop]. */
export function walkStops(count: number): number[] {
  const { firstStop, lastStop } = ROOM_WALK;
  if (count <= 1) return [firstStop];
  return Array.from(
    { length: count },
    (_, i) => firstStop + ((lastStop - firstStop) * i) / (count - 1),
  );
}

/** Half-width (progress) of each stop's hold. */
export function holdHalfWidth(count: number): number {
  const s = walkStops(count);
  return s.length > 1 ? ROOM_WALK.hold * (s[1]! - s[0]!) : 0.01;
}

const keyframe = (at: number, view: CameraView, dx = 0): CameraKeyframe => ({
  chapter: 'showroom',
  at,
  position: world([view.position[0] + dx, view.position[1], view.position[2]]),
  lookAt: world([view.lookAt[0] + dx, view.lookAt[1], view.lookAt[2]]),
  fov: view.fov,
  roll: 0,
});

/** The doorway between a room and the next: the partition's centre line x, the door's centre z. */
export function doorwayAfter(room: RoomPlan): { x: number; z: number } {
  const door = room.openings.find((o) => o.kind === 'door' && o.wall === 'right');
  if (!door) throw new Error(`Room ${room.index} has no doorway to the next room`);
  return { x: room.bounds.x1 + T, z: door.c };
}

/**
 * Keyframes (world space) from the first stop's hold end to the last room's hold end. The first
 * room's hold starts at the reveal end frame (a static keyframe in timeline.ts, the same view).
 */
export function roomWalkKeyframes(rooms: readonly RoomPlan[] = ROOMS): CameraKeyframe[] {
  const stops = walkStops(rooms.length);
  const h = holdHalfWidth(rooms.length);
  const eye = FLOOR_Y + w.eye;
  const out: CameraKeyframe[] = [];
  rooms.forEach((room, i) => {
    const stop = stops[i]!;
    // A hold drifts a few centimetres sideways, so the camera is never quite still.
    if (i > 0) out.push(keyframe(stop - h, room.view, -w.drift / 2));
    out.push(keyframe(stop + h, room.view, i > 0 ? w.drift / 2 : w.drift));
    const next = rooms[i + 1];
    if (!next) return;
    // Through the doorway: line up with it, pass through its middle, come out the other side,
    // looking ahead into the next room.
    const a = stop + h;
    const b = stops[i + 1]! - h;
    const d = doorwayAfter(room);
    const fov = (room.view.fov + next.view.fov) / 2;
    const pass = (share: number, x: number): CameraKeyframe => ({
      chapter: 'showroom',
      at: a + (b - a) * share,
      position: world([x, eye, d.z]),
      lookAt: world([x + w.lookAhead, eye - w.lookDown, d.z + w.lookIn]),
      fov,
      roll: 0,
    });
    out.push(pass(0.3, d.x - w.approach), pass(0.5, d.x), pass(0.7, d.x + w.approach));
  });
  return out;
}

/**
 * Where the walk is, as a continuous room coordinate: i while holding at room i, easing to i + 1
 * through the doorway in between. Used for the overlay strip, the daylight and which rooms are
 * mounted.
 */
export function roomCoordinate(progress: number, count: number = ROOMS.length): number {
  // The story's own rooms use the stops built once (this runs every frame).
  const stops = count === ROOMS.length ? WALK_STOPS : walkStops(count);
  const h = count === ROOMS.length ? WALK_HOLD : holdHalfWidth(count);
  if (progress <= stops[0]! + h) return 0;
  for (let i = 0; i < count - 1; i++) {
    const a = stops[i]! + h;
    const b = stops[i + 1]! - h;
    if (progress < b) {
      const t = Math.min(Math.max((progress - a) / (b - a), 0), 1);
      return i + t * t * (3 - 2 * t);
    }
    if (progress <= stops[i + 1]! + h) return i + 1;
  }
  return count - 1;
}

/** The stop nearest a progress value (for the soft snap). */
export function nearestStop(progress: number, count: number = ROOMS.length): number {
  const stops = walkStops(count);
  let best = stops[0]!;
  for (const s of stops) if (Math.abs(s - progress) < Math.abs(best - progress)) best = s;
  return best;
}

/**
 * Where the walk's soft snap should glide to from `progress`, given the stop it last rested at
 * (`from`, or null). Inside a room's commit band (ROOM_WALK.snap.commit of the gap) it settles back;
 * past it, it pages on to the next stop in that direction, and beyond the first or last stop it
 * lets go (returns null: no snap). Without a resting stop, the nearest one.
 */
export function walkSnapTarget(
  progress: number,
  from: number | null,
  count: number = ROOMS.length,
): number | null {
  const stops = walkStops(count);
  if (from === null) return nearestStop(progress, count);
  const i = stops.indexOf(from);
  if (i < 0) return nearestStop(progress, count);
  const gap = stops.length > 1 ? stops[1]! - stops[0]! : 1;
  const away = progress - from;
  if (Math.abs(away) <= ROOM_WALK.snap.commit * gap) return from;
  const dir = Math.sign(away);
  // Moved past one or more stops: the next one beyond, in the direction of travel.
  let j = i + dir;
  while (j >= 0 && j < stops.length && (stops[j]! - progress) * dir < 0) j += dir;
  return j >= 0 && j < stops.length ? stops[j]! : null;
}

export const WALK_STOPS: readonly number[] = walkStops(ROOMS.length);
const WALK_HOLD = holdHalfWidth(ROOMS.length);

/**
 * The doorway crossfade at a room coordinate: the room behind (`a`), the room ahead (`b`) and how
 * far the picture has gone over to it (0..1). The photos swap over the middle `crossfade` share
 * of the doorway pass (config), eased, so each room holds its own picture as long as it can.
 * Writes into `out` (allocates nothing).
 */
export function doorwayMix<T extends { a: number; b: number; mix: number }>(
  coord: number,
  count: number,
  out: T,
): T {
  const a = Math.min(Math.max(Math.floor(coord), 0), Math.max(count - 1, 0));
  const b = Math.min(a + 1, count - 1);
  const share = SHOWROOM.photo.crossfade;
  const t = Math.min(Math.max((coord - a - 0.5) / share + 0.5, 0), 1);
  out.a = a;
  out.b = b;
  out.mix = b === a ? 0 : t * t * (3 - 2 * t);
  return out;
}
