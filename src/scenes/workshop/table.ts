/**
 * The hero table as named parts, and where each part is at any point of the story: pure
 * functions of beat progress (explode, lockJoints), so scrubbing backwards reverses exactly.
 * Poses are in the workshop frame (GRAIN_SURFACE origin). Boards are posed by their top-face
 * centre (their geometry has its top at local y = 0, like the plank); legs and aprons by their
 * centre.
 */
import { WORKSHOP } from './config';
import { FLOOR_Y, LONG_PIECE_Z, PLANK_REST_TOP_Y, TABLE_SIZE, TABLE_TOP_Y } from './layout';

const T = WORKSHOP.table;
const E = T.explode;
const [BOARD_W, BOARD_T] = WORKSHOP.plank.size;

export type Vec3 = [number, number, number];
export interface Pose {
  p: Vec3;
  r: Vec3;
}
export type PartGroup = keyof typeof T.assemble;
export type PartKind = 'board' | 'leg' | 'apronLong' | 'apronShort';

export interface TablePart {
  id: string;
  kind: PartKind;
  group: PartGroup;
  /** Box size (x, y, z), m. Aprons include their tenons. */
  size: Vec3;
  /** Board index across the top (0 = -x side, 1 = middle = the plank). */
  board?: number;
  assembled: Pose;
  exploded: Pose;
  /** Where it flies in from before the explode (the plank: its rest pose on the bench). */
  arrive: Pose;
  /** Explode start (share of the beat). */
  delay: number;
}

const CX = T.centreX;
const CZ = LONG_PIECE_Z;
/** Top depth across the boards (x). */
export const TOP_DEPTH = BOARD_W * T.boards;
const LEG_X = TOP_DEPTH / 2 - T.leg.inset - T.leg.size / 2;
const LEG_Z = TABLE_SIZE.length / 2 - T.leg.inset - T.leg.size / 2;
const LEG_H = TABLE_SIZE.height - BOARD_T;
const APRON_Y = TABLE_TOP_Y - BOARD_T - T.apron.height / 2;
/** Apron centre offset from the table centre: the legs' outer face, set back. */
const APRON_INSET = T.leg.size / 2 - T.apron.setBack - T.apron.thickness / 2;

const pose = (p: Vec3, r: Vec3 = [0, 0, 0]): Pose => ({ p, r });
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];

/** Arrive pose for a part that flies in: its exploded offset pushed further out, plus a lift. */
function arriveFrom(assembled: Pose, exploded: Pose): Pose {
  const offset: Vec3 = [
    exploded.p[0] - assembled.p[0],
    exploded.p[1] - assembled.p[1],
    exploded.p[2] - assembled.p[2],
  ];
  return pose(add(add(exploded.p, scale(offset, T.arrive.out)), [0, T.arrive.lift, 0]), [
    exploded.r[0],
    exploded.r[1] + T.arrive.spin,
    exploded.r[2],
  ]);
}

function buildParts(): TablePart[] {
  const parts: Omit<TablePart, 'delay'>[] = [];
  // Top boards, the plank in the middle. It arrives from its rest pose on the bench.
  for (let i = 0; i < T.boards; i++) {
    const side = i - (T.boards - 1) / 2;
    const assembled = pose([CX + side * BOARD_W, TABLE_TOP_Y, CZ]);
    const exploded = pose(
      [CX + side * (BOARD_W + E.boardGap), TABLE_TOP_Y + E.topLift, CZ],
      [0, 0, -side * E.boardTilt],
    );
    const hero = side === 0;
    parts.push({
      id: hero ? 'top-middle' : side < 0 ? 'top-left' : 'top-right',
      kind: 'board',
      group: 'top',
      board: i,
      size: [BOARD_W, BOARD_T, TABLE_SIZE.length],
      assembled,
      exploded,
      arrive: hero ? pose([0, PLANK_REST_TOP_Y, CZ]) : arriveFrom(assembled, exploded),
    });
  }
  // Aprons: two long (along z) on the x sides, two short (along x) on the z ends.
  for (const sx of [-1, 1]) {
    const assembled = pose([CX + sx * (LEG_X + APRON_INSET), APRON_Y, CZ]);
    const exploded = pose(add(assembled.p, [sx * E.apronOut, E.apronLift, 0]));
    parts.push({
      id: sx < 0 ? 'apron-left' : 'apron-right',
      kind: 'apronLong',
      group: 'aprons',
      size: [T.apron.thickness, T.apron.height, 2 * LEG_Z - T.leg.size + 2 * T.tenon.length],
      assembled,
      exploded,
      arrive: arriveFrom(assembled, exploded),
    });
  }
  for (const sz of [-1, 1]) {
    const assembled = pose([CX, APRON_Y, CZ + sz * (LEG_Z + APRON_INSET)]);
    const exploded = pose(add(assembled.p, [0, E.apronLift, sz * E.apronOut]));
    parts.push({
      id: sz < 0 ? 'apron-back' : 'apron-front',
      kind: 'apronShort',
      group: 'aprons',
      size: [2 * LEG_X - T.leg.size + 2 * T.tenon.length, T.apron.height, T.apron.thickness],
      assembled,
      exploded,
      arrive: arriveFrom(assembled, exploded),
    });
  }
  // Legs at the four corners.
  for (const sz of [-1, 1]) {
    for (const sx of [-1, 1]) {
      const assembled = pose([CX + sx * LEG_X, FLOOR_Y + LEG_H / 2, CZ + sz * LEG_Z]);
      const exploded = pose(add(assembled.p, [sx * E.legOut, E.legLift, sz * E.legOut]), [
        0,
        sx * sz * E.legTurn,
        0,
      ]);
      parts.push({
        id: `leg-${sz < 0 ? 'back' : 'front'}-${sx < 0 ? 'left' : 'right'}`,
        kind: 'leg',
        group: 'legs',
        size: [T.leg.size, LEG_H, T.leg.size],
        assembled,
        exploded,
        arrive: arriveFrom(assembled, exploded),
      });
    }
  }
  // Explode order: the plank leads, then everything else in a gentle stagger.
  const order = ['top-middle', ...parts.map((p) => p.id).filter((id) => id !== 'top-middle')];
  return parts.map((p) => ({ ...p, delay: order.indexOf(p.id) * T.stagger }));
}

export const TABLE_PARTS: readonly TablePart[] = buildParts();

const clamp01 = (t: number) => Math.min(Math.max(t, 0), 1);

/** Weighted ease: slow away, slow in (cubic in-out), for heavy parts in the air. */
export const heavy = (t: number): number => {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2;
};

/**
 * A joint closing: the part glides in on a weighted ease and comes almost home (T.seat.near of
 * the way) by T.seat.glide, pauses there an instant, then is pushed the last millimetres at a
 * steady speed and stops dead at 1 (by T.seat.glide + T.seat.push). Never past 1, no rebound.
 */
export function seat(t: number): number {
  const { near, glide, push } = T.seat;
  const x = clamp01(t);
  if (x <= glide) return near * heavy(x / glide);
  return near + (1 - near) * clamp01((x - glide) / push);
}

/** Share of a group's window at which the joint is home (the click). */
export const SEAT_T = T.seat.glide + T.seat.push;

/** A group's progress through BEATS.lockJoints (0..1). */
export function groupProgress(group: PartGroup, lock: number): number {
  const [a, b] = T.assemble[group];
  return clamp01((lock - a) / (b - a));
}

/** A part's progress through its explode flight (0..1). */
export function flightProgress(part: TablePart, explode: number): number {
  return clamp01((explode - part.delay) / T.flight);
}

/**
 * Writes a part's pose at (explode, lock) into `out` (no allocation). Before the assembly it
 * flies from `arrive` to `exploded` on a curve (a lifted quadratic Bezier), weighted; during the
 * assembly it glides from `exploded` to `assembled` and the joint closes with a short firm stop.
 */
export function partPose(part: TablePart, explode: number, lock: number, out: Pose): Pose {
  const { arrive: a, exploded: x, assembled: s } = part;
  if (lock > 0) {
    const k = seat(groupProgress(part.group, lock));
    for (let i = 0; i < 3; i++) {
      out.p[i] = x.p[i]! + (s.p[i]! - x.p[i]!) * k;
      out.r[i] = x.r[i]! + (s.r[i]! - x.r[i]!) * k;
    }
    return out;
  }
  const t = heavy(flightProgress(part, explode));
  const u = 1 - t;
  for (let i = 0; i < 3; i++) {
    const mid = (a.p[i]! + x.p[i]!) / 2 + (i === 1 ? T.arc : 0);
    out.p[i] = u * u * a.p[i]! + 2 * u * t * mid + t * t * x.p[i]!;
    out.r[i] = a.r[i]! + (x.r[i]! - a.r[i]!) * t;
  }
  return out;
}

/** A fresh pose to write into (allocate once, at mount). */
export const createPose = (): Pose => ({ p: [0, 0, 0], r: [0, 0, 0] });

/** The middle board (the plank we cut). */
export const HERO_BOARD = TABLE_PARTS.find((p) => p.id === 'top-middle')!;
/** Leg height (m), for the diagram's dimension line. */
export const LEG_HEIGHT = LEG_H;
