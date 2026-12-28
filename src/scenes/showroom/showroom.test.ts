import { Vector3 } from 'three';
import { stagingRooms, stagingPieces } from '@/content/staging';
import { describe, expect, it } from 'vitest';
import type { StagingPiece, StagingRoom } from '@/content/schemas';
import { buildCameraPath, createPose, sampleCameraPath } from '@/story/cameraPath';
import { storyKeyframes } from '@/story/cameraPathStore';
import {
  ATMOSPHERE,
  BEATS,
  CAMERA_KEYFRAMES,
  CHAPTERS,
  GRAIN_SURFACE,
  HANDOVER,
  ROOM_WALK,
  STORY_LINES,
  TABLE_HANDOVER,
  TABLE_MACRO_FOCUS,
  UI_TONE_LIGHT,
  type CameraKeyframe,
} from '@/story/timeline';
import { TABLE_TOP_Y } from '@/scenes/workshop/layout';
import { TOP_DEPTH } from '@/scenes/workshop/table';
import { SHOWROOM } from './config';
import {
  buildRooms,
  FLOOR_Y,
  HERO_ROOM,
  ROOMS,
  sizeOf,
  TABLE_X,
  TABLE_Z,
  type RoomPlan,
} from './layout';
import {
  doorwayMix,
  holdHalfWidth,
  nearestStop,
  roomCoordinate,
  roomWalkKeyframes,
  walkSnapTarget,
  walkStops,
} from './walk';

/** A world position in the workshop frame. */
const local = (v: readonly number[]) => v.map((x, i) => x - GRAIN_SURFACE[i]!);
const T = SHOWROOM.room.wallThickness;
const M = SHOWROOM.walk.margin;

const inside = (room: RoomPlan, p: readonly number[], margin: number) => {
  const b = room.bounds;
  return (
    p[0]! > b.x0 + margin &&
    p[0]! < b.x1 - margin &&
    p[1]! > b.y0 + margin &&
    p[1]! < b.y1 - margin &&
    p[2]! > b.z0 + margin &&
    p[2]! < b.z1 - margin
  );
};

/** In a doorway between two rooms, at least `margin` from its jambs and head. */
const inDoorway = (rooms: readonly RoomPlan[], p: readonly number[], margin: number) =>
  rooms.some((room) => {
    const door = room.openings.find((o) => o.kind === 'door' && o.wall === 'right');
    if (!door) return false;
    const x0 = room.bounds.x1 - margin;
    const x1 = room.bounds.x1 + 2 * T + margin;
    return (
      p[0]! >= x0 &&
      p[0]! <= x1 &&
      p[2]! > door.c - door.width / 2 + margin &&
      p[2]! < door.c + door.width / 2 - margin &&
      p[1]! < door.y1 - margin &&
      p[1]! > door.y0 + margin
    );
  });

/** Samples the camera path through the walk; every sample must be inside a room or a doorway,
 *  clear of walls by the walk margin, and clear of every standing piece. */
function walkProblems(rooms: readonly RoomPlan[], keyframes: readonly CameraKeyframe[]): string[] {
  const path = buildCameraPath(keyframes);
  const pose = createPose();
  const stops = walkStops(rooms.length);
  const end = stops.at(-1)! + holdHalfWidth(rooms.length);
  const problems: string[] = [];
  const v = new Vector3();
  for (let p = 0.625; p <= end; p += 0.0002) {
    sampleCameraPath(path, p, pose);
    const c = local(v.copy(pose.position).toArray());
    const ok = rooms.some((r) => inside(r, c, M)) || inDoorway(rooms, c, M);
    if (!ok) problems.push(`wall at ${p.toFixed(4)}: ${c.map((x) => x.toFixed(2)).join(', ')}`);
    for (const room of rooms)
      for (const piece of room.placements) {
        const reach = piece.kind === 'card' ? 0.45 : Math.max(piece.size[0], piece.size[1]) / 2;
        const d = Math.hypot(c[0]! - piece.p[0], c[2]! - piece.p[2]);
        if (d < reach + M) problems.push(`${piece.product.slug} at ${p.toFixed(4)}`);
      }
  }
  return problems;
}

describe('showroom rooms', () => {
  it('one room per branch, in content order, the first the dining room', () => {
    expect(ROOMS.map((r) => r.set.slug)).toEqual(stagingRooms.map((b) => b.slug));
    expect(HERO_ROOM.set.theme).toBe('dining');
    expect(HERO_ROOM.origin[0]).toBe(TABLE_X);
    expect(HERO_ROOM.origin[2]).toBe(TABLE_Z);
  });

  it('every product of a branch stands in its room (model, chairs, card or the hero table)', () => {
    for (const room of ROOMS) {
      const mine = stagingPieces.filter((p) => p.room === room.set.slug).map((p) => p.slug);
      const shown = room.placements.map((p) => p.product.slug);
      if (room.chairProduct) shown.push(room.chairProduct.slug);
      if (room.index === 0) shown.push('meskel-dining-table');
      expect(shown.sort()).toEqual([...mine].sort());
    }
  });

  it('pieces without a model, or without a place in their room, stand as photo cards', () => {
    const cards = ROOMS.flatMap((r) => r.placements.filter((p) => p.kind === 'card'));
    expect(cards.length).toBeGreaterThan(0);
    // A card is a piece without a model, or one whose room has no place for it (no anchor).
    for (const c of cards) {
      const room = ROOMS.find((r) => r.placements.includes(c))!;
      const fits = room.kit.anchors.filter((a) => a.accepts.includes(c.product.category)).length;
      const wanted = room.placements.filter(
        (p) => p.product.category === c.product.category && SHOWROOM.models[p.product.slug],
      ).length;
      if (SHOWROOM.models[c.product.slug]) expect(fits).toBeLessThan(wanted);
    }
  });

  it('everything stands inside its room, off the walls', () => {
    for (const room of ROOMS) {
      for (const p of room.placements) {
        const reach = Math.max(p.size[0], p.size[1]) / 2;
        const across = p.kind === 'card' ? 0.3 : reach;
        expect(inside(room, [p.p[0], room.bounds.y0 + 0.5, p.p[2]], 0)).toBe(true);
        // A piece's footprint is inside the room (rotated pieces: the depth runs along x).
        const turned = Math.abs(Math.sin(p.rotY)) > 0.7;
        const hx = p.kind === 'card' ? across : (turned ? p.size[1] : p.size[0]) / 2;
        const hz = p.kind === 'card' ? across : (turned ? p.size[0] : p.size[1]) / 2;
        expect(p.p[0] - hx).toBeGreaterThanOrEqual(room.bounds.x0 - 1e-6);
        expect(p.p[0] + hx).toBeLessThanOrEqual(room.bounds.x1 + 1e-6);
        expect(p.p[2] - hz).toBeGreaterThanOrEqual(room.bounds.z0 - 1e-6);
        expect(p.p[2] + hz).toBeLessThanOrEqual(room.bounds.z1 + 1e-6);
      }
    }
  });

  it('the hero room holds the table and its chairs, clear of the top and of each other', () => {
    const chairs = HERO_ROOM.chairs;
    const [cw] = sizeOf(HERO_ROOM.chairProduct!);
    expect(chairs.length).toBe(SHOWROOM.chairs.perSide * 2);
    for (const c of chairs) expect(Math.abs(c.p[0] - TABLE_X)).toBeGreaterThan(TOP_DEPTH / 2);
    for (let i = 0; i < chairs.length; i++)
      for (let j = i + 1; j < chairs.length; j++) {
        const a = chairs[i]!.p;
        const b = chairs[j]!.p;
        expect(Math.hypot(a[0] - b[0], a[2] - b[2])).toBeGreaterThan(cw);
      }
  });

  it('doorways fit their walls, below the ceiling, on one walk line', () => {
    for (const room of ROOMS) {
      const b = room.bounds;
      for (const o of room.openings) {
        expect(o.kind).toBe('door');
        expect(o.y1).toBeLessThan(b.y1);
        const [lo, hi] = o.wall === 'left' || o.wall === 'right' ? [b.z0, b.z1] : [b.x0, b.x1];
        expect(o.c - o.width / 2).toBeGreaterThan(lo);
        expect(o.c + o.width / 2).toBeLessThan(hi);
        expect(o.c).toBeCloseTo(ROOMS[0]!.openings[0]!.c, 9);
      }
    }
    expect(ROOMS[0]!.openings.some((o) => o.wall === 'left')).toBe(false);
    expect(ROOMS.at(-1)!.openings.some((o) => o.wall === 'right')).toBe(false);
  });

  it('each room stands beside the last, with the photo taken inside it', () => {
    for (let i = 1; i < ROOMS.length; i++)
      expect(ROOMS[i]!.bounds.x0).toBeCloseTo(
        ROOMS[i - 1]!.bounds.x1 + 2 * SHOWROOM.room.wallThickness,
        9,
      );
    for (const room of ROOMS) {
      const c = room.photoCentre;
      expect(inside(room, [c[0], FLOOR_Y + room.photo.height, c[2]], M)).toBe(true);
    }
  });

  it("every room stop is where its photo was taken, at the photographer's height", () => {
    for (const room of ROOMS) {
      const [x, y, z] = room.view.position;
      expect(x).toBeCloseTo(room.photoCentre[0], 6);
      expect(z).toBeCloseTo(room.photoCentre[2], 6);
      expect(y - FLOOR_Y).toBeCloseTo(room.photo.height, 6);
    }
  });
});

describe('showroom walk', () => {
  it('stops spread over the walk, inside the showroom chapter', () => {
    const chapter = CHAPTERS.find((c) => c.id === 'showroom')!;
    const stops = walkStops(ROOMS.length);
    expect(stops.length).toBe(ROOMS.length);
    expect(stops[0]).toBe(ROOM_WALK.firstStop);
    expect(stops.at(-1)).toBeCloseTo(ROOM_WALK.lastStop, 9);
    expect(stops.at(-1)! + holdHalfWidth(ROOMS.length)).toBeLessThan(chapter.end);
    expect(ROOM_WALK.overlay.start).toBeGreaterThan(chapter.start);
  });

  it('the composed path is strictly ascending and stays one path', () => {
    const k = storyKeyframes();
    for (let i = 1; i < k.length; i++) expect(k[i]!.at).toBeGreaterThan(k[i - 1]!.at);
    const showroom = CHAPTERS.find((c) => c.id === 'showroom')!;
    for (const f of roomWalkKeyframes()) {
      expect(f.at).toBeGreaterThan(showroom.start);
      expect(f.at).toBeLessThan(showroom.end);
    }
  });

  it('never comes near a wall except through a doorway, or into a piece', () => {
    expect(walkProblems(ROOMS, storyKeyframes())).toEqual([]);
  });

  it('holds still on each room at its stop, and the room coordinate follows', () => {
    const path = buildCameraPath(storyKeyframes());
    const pose = createPose();
    const stops = walkStops(ROOMS.length);
    stops.forEach((s, i) => {
      expect(roomCoordinate(s)).toBe(i);
      expect(nearestStop(s + 0.004)).toBe(s);
      sampleCameraPath(path, s, pose);
      const c = local(pose.position.toArray());
      expect(inside(ROOMS[i]!, c, M)).toBe(true);
    });
    // Monotonic between stops.
    let last = -1;
    for (let p = 0.6; p <= 0.9; p += 0.001) {
      const c = roomCoordinate(p);
      expect(c).toBeGreaterThanOrEqual(last);
      last = c;
    }
  });

  it('crossfades to the next room around the doorway, holding each room at its stop', () => {
    const m = { a: 0, b: 0, mix: 0 };
    expect(doorwayMix(0, ROOMS.length, m)).toEqual({ a: 0, b: 1, mix: 0 });
    expect(doorwayMix(0.5, ROOMS.length, m).mix).toBeCloseTo(0.5, 9);
    expect(doorwayMix(0.999, ROOMS.length, m).mix).toBe(1);
    expect(doorwayMix(1, ROOMS.length, m)).toEqual({ a: 1, b: 2, mix: 0 });
    const last = ROOMS.length - 1;
    expect(doorwayMix(last, ROOMS.length, m)).toEqual({ a: last, b: last, mix: 0 });
    let prev = -1;
    for (let c = 0; c < 1; c += 0.01) {
      const x = doorwayMix(c, ROOMS.length, m).mix;
      expect(x).toBeGreaterThanOrEqual(prev);
      prev = x;
    }
  });

  it('a fifth branch in content adds a fifth room and walk, with no code change', () => {
    const extra: StagingRoom = { ...stagingRooms[1]!, slug: 'test-branch' };
    const extraProducts: StagingPiece[] = stagingPieces
      .filter((p) => p.room === stagingRooms[1]!.slug)
      .map((p) => ({ ...p, slug: `${p.slug}-test`, room: 'test-branch' }));
    const rooms = buildRooms([...stagingRooms, extra], [...stagingPieces, ...extraProducts]);
    expect(rooms.length).toBe(stagingRooms.length + 1);
    const last = rooms.at(-1)!;
    expect(last.placements.length).toBe(extraProducts.length);
    // New slugs have no model registered, so every piece is a photo card.
    expect(last.placements.every((p) => p.kind === 'card')).toBe(true);
    const keyframes = [...CAMERA_KEYFRAMES, ...roomWalkKeyframes(rooms)].sort(
      (a, b) => a.at - b.at,
    );
    for (let i = 1; i < keyframes.length; i++)
      expect(keyframes[i]!.at).toBeGreaterThan(keyframes[i - 1]!.at);
    expect(walkProblems(rooms, keyframes)).toEqual([]);
  });

  it('the walk line belongs to the first room and its doorway', () => {
    const line = STORY_LINES.showroomWalk;
    expect(line.start).toBeGreaterThanOrEqual(CHAPTERS.find((c) => c.id === 'showroom')!.start);
    expect(line.end).toBeLessThan(walkStops(ROOMS.length)[1]!);
  });
});

describe('table hand-over', () => {
  it('starts on the oiled macro, after the oil and the grain hand-over, inside the reveal', () => {
    const reveal = CHAPTERS.find((c) => c.id === 'tableReveal')!;
    for (const tier of ['high', 'low'] as const) {
      const t = TABLE_HANDOVER[tier];
      expect(t.start).toBeGreaterThan(HANDOVER[tier].end);
      expect(t.start).toBeGreaterThanOrEqual(BEATS.oilPass.end);
      expect(t.start).toBeGreaterThanOrEqual(reveal.start);
      expect(t.end).toBeLessThan(reveal.end);
      expect(t.end).toBeGreaterThan(t.start);
    }
    // The low tier crossfades while the frame is still all grain.
    expect(TABLE_HANDOVER.low.end).toBeLessThan(TABLE_HANDOVER.high.end);
  });

  it('grows from the macro focus on the table top', () => {
    expect(local(TABLE_MACRO_FOCUS)[1]).toBeCloseTo(TABLE_TOP_Y, 3);
    const r = SHOWROOM.wipe.radius;
    expect(r[1]).toBeGreaterThan(r[0]);
  });

  it('the pull back stays inside the hero room once it shows', () => {
    for (const k of CAMERA_KEYFRAMES) {
      if (k.at < TABLE_HANDOVER.high.end || k.chapter !== 'tableReveal') continue;
      expect(inside(HERO_ROOM, local(k.position), 0.2)).toBe(true);
    }
    const first = CAMERA_KEYFRAMES.find((f) => f.chapter === 'showroom')!;
    expect(inside(HERO_ROOM, local(first.position), M)).toBe(true);
  });

  it('air clears and the UI turns dark only once the room is in', () => {
    const clear = ATMOSPHERE.find((a) => a.at > BEATS.oilPass.end && a.fogDensity === 0)!;
    expect(clear.at).toBeGreaterThanOrEqual(TABLE_HANDOVER.high.start);
    expect(UI_TONE_LIGHT.start).toBeGreaterThan(TABLE_HANDOVER.high.start);
  });
});

describe('walk snap paging (walkSnapTarget)', () => {
  const stops = walkStops(4);
  const gap = stops[1]! - stops[0]!;
  const small = ROOM_WALK.snap.commit * gap * 0.5;
  const swipe = gap / 3; // about one phone swipe

  it('settles a small nudge back to the room it rested at', () => {
    expect(walkSnapTarget(stops[1]! + small, stops[1]!, 4)).toBe(stops[1]);
    expect(walkSnapTarget(stops[1]! - small, stops[1]!, 4)).toBe(stops[1]);
  });
  it('pages one swipe on to the next room, either way', () => {
    expect(walkSnapTarget(stops[1]! + swipe, stops[1]!, 4)).toBe(stops[2]);
    expect(walkSnapTarget(stops[1]! - swipe, stops[1]!, 4)).toBe(stops[0]);
  });
  it('goes to the next stop beyond a fling past several rooms', () => {
    expect(walkSnapTarget(stops[2]! + 0.1 * gap, stops[0]!, 4)).toBe(stops[3]);
  });
  it('lets go past the first and last rooms instead of pulling back', () => {
    expect(walkSnapTarget(stops[3]! + swipe, stops[3]!, 4)).toBeNull();
    expect(walkSnapTarget(stops[0]! - swipe, stops[0]!, 4)).toBeNull();
  });
  it('without a resting room, snaps to the nearest', () => {
    expect(walkSnapTarget(stops[2]! - 0.3 * gap, null, 4)).toBe(stops[2]);
  });
});
