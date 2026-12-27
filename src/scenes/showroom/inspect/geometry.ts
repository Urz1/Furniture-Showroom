/**
 * Inspect mode, pure part (no three.js, unit-tested): which pieces a room offers, where a lifted
 * piece may slide and how far it may turn without touching a wall or another piece, and the
 * camera that frames it in the part of the screen the card leaves free.
 */
import type { StagingPiece } from '@/content/schemas';
import { SHOWROOM } from '../config';
import {
  FLOOR_Y,
  sizeOf,
  TABLE_LENGTH,
  TABLE_X,
  TABLE_Z,
  type RoomPlan,
  type Vec3,
} from '../layout';
import { TOP_DEPTH } from '@/scenes/workshop/table';
import { TABLE_SIZE } from '@/scenes/workshop/layout';
import { INSPECT } from './config';

export type PickKind = 'model' | 'card' | 'chair' | 'hero';

/** Something the visitor can pick up: a placed product, one dining chair, or the hero table. */
export interface Pickable {
  /** Unique within its room: the product slug, or slug#i for chair i. */
  key: string;
  slug: string;
  product: StagingPiece;
  kind: PickKind;
  room: number;
  /** Centre of its footprint on the floor (workshop frame) and its own turn. */
  p: Vec3;
  rotY: number;
  /** Footprint half extents in its own frame: x (width) and z (depth). */
  half: [number, number];
  height: number;
  /** Chair instance index in the room's instanced chairs. */
  instance?: number;
}

const card = SHOWROOM.card;
/** A card on its easel: footprint half extents and height. */
const CARD_HALF: [number, number] = [card.size[0] / 2 + card.frame, card.splay / 2 + card.leg];
const CARD_HEIGHT = card.y + card.size[1] / 2 + card.frame;

/** Every piece in a room, in the order a keyboard visits them (hero first, then the plan). */
export function pickables(room: RoomPlan): Pickable[] {
  const out: Pickable[] = [];
  if (room.hero) {
    out.push({
      key: room.hero.slug,
      slug: room.hero.slug,
      product: room.hero,
      kind: 'hero',
      room: room.index,
      p: [TABLE_X, FLOOR_Y, TABLE_Z],
      rotY: 0,
      half: [TOP_DEPTH / 2, TABLE_LENGTH / 2],
      height: TABLE_SIZE.height,
    });
  }
  if (room.chairProduct) {
    const s = sizeOf(room.chairProduct);
    room.chairs.forEach((c, i) =>
      out.push({
        key: `${room.chairProduct!.slug}#${i}`,
        slug: room.chairProduct!.slug,
        product: room.chairProduct!,
        kind: 'chair',
        room: room.index,
        p: c.p,
        rotY: c.rotY,
        half: [s[0] / 2, s[1] / 2],
        height: s[2],
        instance: i,
      }),
    );
  }
  for (const pl of room.placements) {
    const isCard = pl.kind === 'card';
    out.push({
      key: pl.product.slug,
      slug: pl.product.slug,
      product: pl.product,
      kind: isCard ? 'card' : 'model',
      room: room.index,
      p: pl.p,
      rotY: pl.rotY,
      half: isCard ? CARD_HALF : [pl.size[0] / 2, pl.size[1] / 2],
      height: isCard ? CARD_HEIGHT : pl.size[2],
    });
  }
  return out;
}

/** The radius of the sphere a piece sweeps as it turns (about its lifted centre). */
export function turnRadius(p: Pickable): number {
  return Math.hypot(p.half[0], p.half[1], p.height / 2);
}

// ---------------------------------------------------------------------------------------------
// Oriented rectangles on the floor (x, z).

interface Rect {
  x: number;
  z: number;
  rot: number;
  hx: number;
  hz: number;
}

function corners(r: Rect): [number, number][] {
  const c = Math.cos(r.rot);
  const s = Math.sin(r.rot);
  // A turn of rot about +y maps local (x, z) to (x c + z s, -x s + z c).
  const out: [number, number][] = [];
  for (const [a, b] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ] as const) {
    const lx = a * r.hx;
    const lz = b * r.hz;
    out.push([r.x + lx * c + lz * s, r.z - lx * s + lz * c]);
  }
  return out;
}

/** Separating-axis test for two oriented rectangles. */
export function rectsOverlap(a: Rect, b: Rect): boolean {
  const ca = corners(a);
  const cb = corners(b);
  for (const r of [a, b]) {
    const c = Math.cos(r.rot);
    const s = Math.sin(r.rot);
    for (const [ax, az] of [
      [c, -s],
      [s, c],
    ] as const) {
      let minA = Infinity;
      let maxA = -Infinity;
      let minB = Infinity;
      let maxB = -Infinity;
      for (const [x, z] of ca) {
        const d = x * ax + z * az;
        minA = Math.min(minA, d);
        maxA = Math.max(maxA, d);
      }
      for (const [x, z] of cb) {
        const d = x * ax + z * az;
        minB = Math.min(minB, d);
        maxB = Math.max(maxB, d);
      }
      if (maxA < minB || maxB < minA) return false;
    }
  }
  return true;
}

const rectOf = (p: Pickable, x = p.p[0], z = p.p[2], rot = p.rotY, grow = 0): Rect => ({
  x,
  z,
  rot,
  hx: p.half[0] + grow,
  hz: p.half[1] + grow,
});

function insideRoom(r: Rect, room: RoomPlan, margin: number): boolean {
  const b = room.bounds;
  return corners(r).every(
    ([x, z]) => x > b.x0 + margin && x < b.x1 - margin && z > b.z0 + margin && z < b.z1 - margin,
  );
}

/** Where a selected piece goes and how far it may turn there. */
export interface Stage {
  /** Floor centre once slid (workshop frame). */
  p: Vec3;
  /** The slide from its own spot (m, along x and z). */
  offset: [number, number];
  /** How far it may turn each way (rad); Math.PI means it may turn all the way round. */
  turnLimit: number;
}

/** How far a piece may turn at (x, z) without touching a wall or anything in `others`. */
function turnLimitAt(p: Pickable, x: number, z: number, room: RoomPlan, others: Rect[]): number {
  const st = INSPECT.stage;
  const clear = (rot: number) => {
    const r = rectOf(p, x, z, rot, st.clearance);
    return insideRoom(r, room, 0) && !others.some((o) => rectsOverlap(r, o));
  };
  if (!clear(p.rotY)) return -1;
  // A rectangle looks the same after half a turn: clear to ±π/2 both ways means clear all round.
  const half = Math.PI / 2;
  let limit = 0;
  for (let a = st.angleStep; a <= half + 1e-9; a += st.angleStep) {
    if (!clear(p.rotY + a) || !clear(p.rotY - a)) return limit;
    limit = a;
  }
  return Math.PI;
}

/**
 * Where a lifted piece should turn: it may slide (along open floor: toward the room's best view,
 * or straight out from where it stands) until it has room for a full turn; failing that, the
 * spot that gives it the widest swing. Pieces already touching it where it stands (a chair tucked
 * under the table) are passed through on the way out.
 */
export function stageFor(p: Pickable, room: RoomPlan, all: readonly Pickable[]): Stage {
  const st = INSPECT.stage;
  const others = all
    .filter((o) => o.key !== p.key)
    .map((o) => {
      if (p.kind !== 'hero' || o.kind !== 'chair') return rectOf(o);
      const [dx, dz] = chairPull(o, p);
      return rectOf(o, o.p[0] + dx, o.p[2] + dz);
    });
  const start = rectOf(p);
  const touching = new Set(others.filter((o) => rectsOverlap(start, o)));
  const free = others.filter((o) => !touching.has(o));

  const toView = [room.view.position[0] - p.p[0], room.view.position[2] - p.p[2]];
  const forward = [Math.sin(p.rotY), Math.cos(p.rotY)];
  const dirs = [toView, forward, [-forward[0]!, -forward[1]!]].map(([x, z]) => {
    const l = Math.hypot(x!, z!) || 1;
    return [x! / l, z! / l] as const;
  });

  let best: Stage = { p: p.p, offset: [0, 0], turnLimit: 0 };
  let bestSlide = 0;
  let found = false;
  for (const [dx, dz] of dirs) {
    for (let d = 0; d <= st.maxSlide + 1e-9; d += st.slideStep) {
      const x = p.p[0] + dx * d;
      const z = p.p[2] + dz * d;
      // The path must stay inside the room and clear of everything it was not already touching.
      const path = rectOf(p, x, z, p.rotY, st.clearance);
      if (!insideRoom(path, room, 0) || free.some((o) => rectsOverlap(path, o))) break;
      const limit = turnLimitAt(p, x, z, room, others);
      if (limit < 0) continue;
      const better =
        limit > best.turnLimit + 1e-6 ||
        (Math.abs(limit - best.turnLimit) < 1e-6 && found && d < bestSlide);
      if (!found || better) {
        best = { p: [x, p.p[1], z], offset: [dx * d, dz * d], turnLimit: limit };
        bestSlide = d;
        found = true;
      }
      if (limit >= Math.PI) break;
    }
  }
  return best;
}

/** How far a chair pushes back (x, z) while the table it stands at is lifted: straight away
 *  from the table's long axis. */
export function chairPull(chair: Pickable, table: Pickable): [number, number] {
  const side = Math.sign(chair.p[0] - table.p[0]) || 1;
  return [side * INSPECT.stage.chairPull, 0];
}

/** The swing (rad each way) a piece makes on its own when it cannot turn all the way round. */
export function swingOf(p: Pickable, stage: Stage): number {
  const cap = p.kind === 'card' ? INSPECT.turn.cardSwing : INSPECT.turn.swing;
  return Math.min(cap, stage.turnLimit);
}

/** May it turn all the way round? (Cards never do: their back is plain.) */
export const turnsFully = (p: Pickable, stage: Stage) =>
  p.kind !== 'card' && stage.turnLimit >= Math.PI;

// ---------------------------------------------------------------------------------------------
// Framing.

/** The screen rectangle (CSS px) the piece may use: the viewport minus the card and the bars. */
export interface FreeRect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** The card's rectangle (CSS px) and the viewport size: where the piece must not be. */
export interface CardLayout {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  vw: number;
  vh: number;
}

/** The free part of the screen: beside a side card, or above a bottom sheet. */
export function freeRect(c: CardLayout): FreeRect {
  const s = INSPECT.screen;
  const side = c.vw >= INSPECT.sideCardMinWidth;
  if (side)
    return {
      x0: s.side,
      y0: s.top,
      x1: Math.max(s.side + 1, c.x0 - s.gap),
      y1: c.vh - s.bottom,
    };
  return { x0: s.side, y0: s.top, x1: c.vw - s.side, y1: Math.max(s.top + 1, c.y0 - s.gap) };
}

/** Where the card will be before it can be measured (the CSS in globals.css, .inspect-card). */
export function predictedCard(vw: number, vh: number): CardLayout {
  if (vw >= INSPECT.sideCardMinWidth) {
    const w = Math.min(Math.max(288, vw * 0.28), 384);
    return { x0: vw - 40 - w, y0: vh * 0.2, x1: vw - 40, y1: vh * 0.8, vw, vh };
  }
  return { x0: 0, y0: vh * 0.54, x1: vw, y1: vh, vw, vh };
}

export interface InspectView {
  position: Vec3;
  lookAt: Vec3;
  fov: number;
}

type V = [number, number, number];
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: V, b: V, k = 1): V => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const norm = (a: V): V => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const cross = (a: V, b: V): V => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

/**
 * The three-quarter view of a lifted piece: its turning sphere (centre, radius) fits inside the
 * free part of the screen, the camera stays inside the room, and the piece sits in the middle of
 * the free part (so the card never covers it). `zoom` scales the distance (wheel, pinch).
 */
export function frameInspect(
  centre: Vec3,
  radius: number,
  room: RoomPlan,
  cardLayout: CardLayout,
  zoom = 1,
): InspectView {
  const cam = INSPECT.camera;
  const free = freeRect(cardLayout);
  const { vw, vh } = cardLayout;
  const aspect = vw / vh;
  // Free region in normalised device coordinates: half sizes and centre.
  const hwx = (free.x1 - free.x0) / vw;
  const hwy = (free.y1 - free.y0) / vh;
  const cx = (free.x0 + free.x1) / vw - 1;
  const cy = 1 - (free.y0 + free.y1) / vh;

  const fit = (tanV: number) => {
    const t = Math.min(hwx * tanV * aspect, hwy * tanV) * cam.fill;
    return Math.max(cam.minDistance, radius / Math.sin(Math.atan(t)));
  };
  const tanV0 = Math.tan(((cam.fov / 2) * Math.PI) / 180);
  const want = fit(tanV0) * zoom;

  // Direction: from the piece toward the room's best view, turned to a three-quarter angle (the
  // side with more room), and raised.
  const b = room.bounds;
  const m = cam.wallMargin;
  const base = Math.atan2(room.view.position[0] - centre[0], room.view.position[2] - centre[2]);
  const reach = (yaw: number, pitch: number = cam.pitch) => {
    const dir: V = norm([
      Math.sin(yaw) * Math.cos(pitch),
      Math.sin(pitch),
      Math.cos(yaw) * Math.cos(pitch),
    ]);
    // Largest t with centre + dir t inside the room box (shrunk by the margin).
    let t = Infinity;
    const lim: [number, number, number][] = [
      [dir[0], b.x0 + m - centre[0], b.x1 - m - centre[0]],
      [dir[1], b.y0 + m - centre[1], b.y1 - m - centre[1]],
      [dir[2], b.z0 + m - centre[2], b.z1 - m - centre[2]],
    ];
    for (const [d, lo, hi] of lim) {
      if (d > 1e-6) t = Math.min(t, hi / d);
      else if (d < -1e-6) t = Math.min(t, lo / d);
    }
    return { dir, t: Math.max(0, t) };
  };
  // Preferred three-quarter angles first; if a wall is too close on both, try the other angles
  // and take the first with room enough, else the one with the most room.
  let pick = reach(base + cam.yaw);
  for (const k of cam.yawFallbacks) {
    if (pick.t >= want) break;
    const next = reach(base + cam.yaw * k);
    if (next.t > pick.t) pick = next;
  }
  // Still short (a big piece in a small room): look down on it from higher, toward the ceiling.
  for (const pitch of cam.pitchFallbacks) {
    if (pick.t >= want) break;
    for (const k of [1, ...cam.yawFallbacks]) {
      const next = reach(base + cam.yaw * k, pitch);
      if (next.t > pick.t) pick = next;
    }
  }
  const dist = Math.max(cam.minDistance, Math.min(want, pick.t));

  // A wall stopped the camera short: widen the lens (to its limit) so the piece still fits.
  let fov: number = cam.fov;
  if (dist < want - 1e-6) {
    const s = Math.min(0.99, (radius * zoom) / dist);
    const tanV = s / Math.sqrt(1 - s * s) / (Math.min(hwx * aspect, hwy) * cam.fill);
    fov = Math.min(cam.fovMax, (2 * Math.atan(tanV) * 180) / Math.PI);
  }
  const position = add(centre, pick.dir, dist);
  // Aim off the piece so it lands in the middle of the free region (cx, cy in NDC).
  const tanV = Math.tan(((fov / 2) * Math.PI) / 180);
  const f = norm(sub(centre, position));
  const right = norm(cross(f, [0, 1, 0]));
  const up = cross(right, f);
  let look = add(centre, right, -cx * dist * tanV * aspect);
  look = add(look, up, -cy * dist * tanV);
  return { position, lookAt: look, fov };
}
