/**
 * Showroom room plans, derived from the content and the config: one room per branch in
 * branches.ts (in that order), furnished with that branch's products from products.ts. Pure
 * data (no three.js), unit-tested. Positions are offsets (m) in the workshop frame (from
 * GRAIN_SURFACE): the first room is built around the hero table where the workshop assembled it,
 * so the table never moves; each further room stands beside the last along +x.
 */
import { branches as contentBranches } from '@/content/branches';
import { products as contentProducts } from '@/content/products';
import type { Branch, Product } from '@/content/schemas';
import { WORKSHOP } from '@/scenes/workshop/config';
import { FLOOR_Y, LONG_PIECE_Z, TABLE_SIZE, TABLE_TOP_Y } from '@/scenes/workshop/layout';
import { TOP_DEPTH } from '@/scenes/workshop/table';
import { CAMERA_KEYFRAMES, GRAIN_SURFACE } from '@/story/timeline';
import { SHOWROOM, type KitAnchor, type PieceModel, type RoomKit } from './config';

export type Vec3 = [number, number, number];
export type Wall = 'left' | 'right' | 'back' | 'front';

export { FLOOR_Y, TABLE_TOP_Y };

/** The hero table's centre on the floor plan (x, z): the first room's origin. */
export const TABLE_X = WORKSHOP.table.centreX;
export const TABLE_Z = LONG_PIECE_Z;
export const TABLE_LENGTH = TABLE_SIZE.length;

const r = SHOWROOM.room;
const T = r.wallThickness;

export interface Bounds {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  z0: number;
  z1: number;
}

/** A hole in a wall: centre along the wall (z for side walls, x for back and front), width, and
 *  bottom and top heights. */
export interface Opening {
  kind: 'window' | 'door';
  wall: Wall;
  c: number;
  width: number;
  y0: number;
  y1: number;
}

/** A product standing in a room: as its 3D model, or as a framed photo card. `p` is its centre
 *  on the floor, `rotY` its turn (it faces +z unturned), `size` width, depth, height (m). */
export interface Placement {
  product: Product;
  kind: 'model' | 'card';
  model: PieceModel | null;
  p: Vec3;
  rotY: number;
  size: [number, number, number];
}

/** A dining chair's placement: seat centre on the floor and its turn. */
export interface ChairPose {
  p: Vec3;
  rotY: number;
}

export interface CameraView {
  position: Vec3;
  lookAt: Vec3;
  fov: number;
}

export interface RoomPlan {
  index: number;
  branch: Branch;
  kit: RoomKit;
  /** Floor reference point the kit is laid out from (the first room: the table centre). */
  origin: Vec3;
  bounds: Bounds;
  centre: Vec3;
  openings: Opening[];
  windowsWall: 'left' | 'back';
  placements: Placement[];
  /** Chairs around the dining table, if the room has dining chairs. */
  chairs: ChairPose[];
  /** The product the chairs are, if any. */
  chairProduct: Product | null;
  /** The hero table's product (first room only): the workshop's own table stands for it. */
  hero: Product | null;
  rug: { p: Vec3; size: [number, number] } | null;
  pendant: { p: Vec3 } | null;
  art: { p: Vec3 } | null;
  /** The room's best view (the walk holds and snaps here), workshop frame. */
  view: CameraView;
  /** The room's photo, and where it was taken: the floor point under the photographer (workshop
   *  frame), the dome's centre. */
  photo: RoomKit['photo'];
  photoCentre: Vec3;
}

/** Product size in metres: width (x), depth (z), height. */
export const sizeOf = (p: Product): [number, number, number] => [
  p.dimensionsCm.width / 100,
  p.dimensionsCm.depth / 100,
  p.dimensionsCm.height / 100,
];

const toFrame = (v: readonly number[]): Vec3 => [
  v[0]! - GRAIN_SURFACE[0],
  v[1]! - GRAIN_SURFACE[1],
  v[2]! - GRAIN_SURFACE[2],
];

/** The first room's view: the table reveal's end frame, the first showroom keyframe. */
function firstRoomView(): CameraView {
  const k = CAMERA_KEYFRAMES.find((x) => x.chapter === 'showroom');
  if (!k) throw new Error('timeline.ts needs a showroom keyframe (the reveal end frame)');
  return { position: toFrame(k.position), lookAt: toFrame(k.lookAt), fov: k.fov };
}

/** Doorways in the side walls where the walk line crosses them (none before the first room or
 *  after the last). The photos are the rooms, so these are where the camera passes, not holes
 *  in a drawn wall. */
function doorOpenings(index: number, count: number, origin: Vec3, kit: RoomKit): Opening[] {
  const d = SHOWROOM.door;
  const door = (wall: Wall): Opening => ({
    kind: 'door',
    wall,
    c: origin[2] + kit.doorZ,
    width: d.width,
    y0: FLOOR_Y,
    y1: FLOOR_Y + d.height,
  });
  const out: Opening[] = [];
  if (index > 0) out.push(door('left'));
  if (index < count - 1) out.push(door('right'));
  return out;
}

/** Centre and turn of a piece at an anchor (against a wall: its back `wallGap` off the wall). */
function anchorPose(a: KitAnchor, size: readonly number[], origin: Vec3, b: Bounds) {
  const gap = SHOWROOM.casework.wallGap;
  const d = size[1]! / 2;
  const x = origin[0] + a.at[0];
  const z = origin[2] + a.at[1];
  switch (a.wall) {
    case 'back':
      return { p: [x, FLOOR_Y, b.z0 + gap + d] as Vec3, rotY: 0 };
    case 'right':
      return { p: [b.x1 - gap - d, FLOOR_Y, z] as Vec3, rotY: -Math.PI / 2 };
    case 'left':
      return { p: [b.x0 + gap + d, FLOOR_Y, z] as Vec3, rotY: Math.PI / 2 };
    default:
      return { p: [x, FLOOR_Y, z] as Vec3, rotY: a.turn ?? 0 };
  }
}

/** Chairs along both long sides (x) of a table running along z, each nudged (config jitter). */
export function chairsAround(
  table: { x: number; z: number; depth: number },
  chairSize: readonly number[],
): ChairPose[] {
  const c = SHOWROOM.chairs;
  const out: ChairPose[] = [];
  const reach = table.depth / 2 + c.gap + chairSize[1]! / 2;
  let i = 0;
  for (const side of [-1, 1]) {
    for (let k = 0; k < c.perSide; k++) {
      const [pull, turn] = c.jitter[i++ % c.jitter.length]!;
      const along = (k - (c.perSide - 1) / 2) * c.spacing;
      out.push({
        p: [table.x + side * (reach + pull), FLOOR_Y, table.z + along],
        // Unturned a chair faces +z; turn it to face the table (+x from the left side).
        rotY: side * -Math.PI * 0.5 + turn,
      });
    }
  }
  return out;
}

/** Turn (about y) that makes something at (x, z), facing +z unturned, face the point (tx, tz). */
const facing = (x: number, z: number, tx: number, tz: number) => Math.atan2(tx - x, tz - z);

/**
 * Where a room's origin stands: the first room's is the hero table's centre; each further room
 * stands beside the last along +x (a wall's thickness twice between them), with its walk line
 * on the first room's (so the camera walks one straight line through every doorway).
 */
function roomOrigin(kit: RoomKit, previous: RoomPlan | null, first: RoomKit): Vec3 {
  if (!previous) return [TABLE_X, FLOOR_Y, TABLE_Z];
  const walkZ = TABLE_Z + first.doorZ;
  return [previous.bounds.x1 + 2 * T - kit.extent.x[0], FLOOR_Y, walkZ - kit.doorZ];
}

function buildRoom(
  branch: Branch,
  index: number,
  count: number,
  products: readonly Product[],
  previous: RoomPlan | null,
  first: RoomKit,
): RoomPlan {
  const kit: RoomKit = SHOWROOM.kits[branch.theme];
  const origin = roomOrigin(kit, previous, first);
  const bounds: Bounds = {
    x0: origin[0] + kit.extent.x[0],
    x1: origin[0] + kit.extent.x[1],
    y0: FLOOR_Y,
    y1: FLOOR_Y + r.height,
    z0: origin[2] + kit.extent.z[0],
    z1: origin[2] + kit.extent.z[1],
  };
  const at = (v: readonly number[], y = FLOOR_Y): Vec3 => [origin[0] + v[0]!, y, origin[2] + v[1]!];
  const fromOrigin = (v: readonly number[]): Vec3 => [
    origin[0] + v[0]!,
    FLOOR_Y + v[1]!,
    origin[2] + v[2]!,
  ];
  const view: CameraView =
    index === 0
      ? firstRoomView()
      : {
          position: fromOrigin(kit.view.position),
          lookAt: fromOrigin(kit.view.lookAt),
          fov: kit.view.fov,
        };

  const placements: Placement[] = [];
  const cards: Product[] = [];
  const used = new Set<KitAnchor>();
  let chairs: ChairPose[] = [];
  let chairProduct: Product | null = null;
  let table: { x: number; z: number; depth: number } | null = null;
  let hero: Product | null = null;
  const chairProducts: Product[] = [];

  for (const product of products) {
    const model = SHOWROOM.models[product.slug] ?? null;
    const anchor = kit.anchors.find((a) => !used.has(a) && a.accepts.includes(product.category));
    const size = sizeOf(product);
    // The hero table is the workshop's own table, already standing in the first room.
    if (model?.kind === 'hero' && index === 0) {
      if (anchor) used.add(anchor);
      table = { x: TABLE_X, z: TABLE_Z, depth: TOP_DEPTH };
      hero = product;
      continue;
    }
    if (!anchor || !model || model.kind === 'hero') {
      cards.push(product);
      continue;
    }
    used.add(anchor);
    if (model.kind === 'diningChairs') {
      chairProducts.push(product);
      continue;
    }
    const pose = anchorPose(anchor, size, origin, bounds);
    placements.push({ product, kind: 'model', model, p: pose.p, rotY: pose.rotY, size });
    if (product.category === 'Dining table' && !table)
      table = { x: pose.p[0], z: pose.p[2], depth: size[0] };
  }

  // Chairs need a table to stand around; without one they are a card like any other piece.
  for (const product of chairProducts) {
    if (table && chairs.length === 0) {
      chairs = chairsAround(table, sizeOf(product));
      chairProduct = product;
    } else cards.push(product);
  }

  cards.forEach((product, k) => {
    // Kit card spots first; any further cards line up along the back wall from the right.
    const spot = kit.cards[k];
    const p: Vec3 = spot
      ? at(spot.at)
      : [bounds.x1 - 0.7 - (k - kit.cards.length) * 0.85, FLOOR_Y, bounds.z0 + 0.7];
    placements.push({
      product,
      kind: 'card',
      model: null,
      p,
      rotY: facing(p[0], p[2], view.position[0], view.position[2]),
      size: sizeOf(product),
    });
  });

  return {
    index,
    branch,
    kit,
    origin,
    bounds,
    centre: [(bounds.x0 + bounds.x1) / 2, FLOOR_Y + 1, (bounds.z0 + bounds.z1) / 2],
    openings: doorOpenings(index, count, origin, kit),
    windowsWall: index === 0 ? 'left' : 'back',
    placements,
    chairs,
    chairProduct,
    hero,
    rug: kit.rug ? { p: at(kit.rug.at), size: [kit.rug.size[0], kit.rug.size[1]] } : null,
    pendant: kit.pendant ? { p: at(kit.pendant.at, FLOOR_Y + kit.pendant.rim) } : null,
    art: kit.art
      ? { p: [origin[0] + kit.art.x, FLOOR_Y + kit.art.y, bounds.z0 + SHOWROOM.art.frame / 2] }
      : null,
    view,
    photo: kit.photo,
    photoCentre: [origin[0] + kit.photo.centre[0], FLOOR_Y, origin[2] + kit.photo.centre[1]],
  };
}

/** Every room, from branches and products (both default to src/content). The first branch must
 *  be a dining room: the hero table is revealed in it. */
export function buildRooms(
  branches: readonly Branch[] = contentBranches,
  products: readonly Product[] = contentProducts,
): RoomPlan[] {
  if (branches[0]?.theme !== 'dining')
    throw new Error('The first branch in branches.ts must be the dining room (the hero table)');
  const first = SHOWROOM.kits.dining;
  const rooms: RoomPlan[] = [];
  branches.forEach((b, i) => {
    rooms.push(
      buildRoom(
        b,
        i,
        branches.length,
        products.filter((p) => p.branch === b.slug),
        rooms[i - 1] ?? null,
        first,
      ),
    );
  });
  return rooms;
}

/** The rooms from src/content. */
export const ROOMS: readonly RoomPlan[] = buildRooms();
export const HERO_ROOM = ROOMS[0]!;

/** Index of the room a product stands in (-1 if none): its branch's room. */
export function roomOfPiece(slug: string, rooms: readonly RoomPlan[] = ROOMS): number {
  return rooms.findIndex(
    (r) =>
      r.hero?.slug === slug ||
      r.chairProduct?.slug === slug ||
      r.placements.some((p) => p.product.slug === slug),
  );
}
