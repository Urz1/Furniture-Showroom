/** Workshop heights derived from the config (offsets from GRAIN_SURFACE, m). */
import { stagingPieces } from '@/content/staging';
import { WORKSHOP } from './config';

const { plank, bench } = WORKSHOP;
/** Top surface of the bench: under the plank once it has dropped. */
export const BENCH_TOP_Y = -plank.size[1] - plank.drop;
/** The floor. */
export const FLOOR_Y = BENCH_TOP_Y - bench.height;
/** Height of the plank's top face once it rests on the bench. */
export const PLANK_REST_TOP_Y = -plank.drop;

const room = WORKSHOP.room;
const dir = WORKSHOP.light.window.direction;
const dirLen = Math.hypot(dir[0], dir[1], dir[2]);
/** Unit vector toward the window light. */
export const WINDOW_DIR: readonly [number, number, number] = [
  dir[0] / dirLen,
  dir[1] / dirLen,
  dir[2] / dirLen,
];
/** Centre of the window pane, just in front of the left wall. */
export const WINDOW_POS: readonly [number, number, number] = [
  room.leftWall.x + 0.01,
  BENCH_TOP_Y + room.window.y,
  room.window.z,
];
/** Centre of the visible light shaft: half its length into the room from the window. */
export const SHAFT_POS: readonly [number, number, number] = [
  WINDOW_POS[0] - WINDOW_DIR[0] * room.shaft.length * 0.5,
  WINDOW_POS[1] - WINDOW_DIR[1] * room.shaft.length * 0.5,
  WINDOW_POS[2] - WINDOW_DIR[2] * room.shaft.length * 0.5,
];

const hero = stagingPieces.find((p) => p.slug === WORKSHOP.table.productSlug);
if (!hero) throw new Error(`Hero product "${WORKSHOP.table.productSlug}" missing from staging.ts`);
/** The hero table's size (m) from its product record: length (z), depth (x), height. */
export const TABLE_SIZE = {
  length: hero.dimensionsCm.width / 100,
  depth: hero.dimensionsCm.depth / 100,
  height: hero.dimensionsCm.height / 100,
} as const;
/** The hero staging piece (the table the story builds). */
export const HERO_PRODUCT = hero;

/** Plank ends along z. */
export const PLANK_Z0 = plank.offsetZ - plank.size[2] / 2;
export const PLANK_Z1 = plank.offsetZ + plank.size[2] / 2;
/** The cut line: it trims the plank to the table's length; the rest is a short offcut. */
export const CUT_Z = PLANK_Z0 + TABLE_SIZE.length;
/** Centre (z) of the long piece that becomes the table's middle top board. */
export const LONG_PIECE_Z = (PLANK_Z0 + CUT_Z) / 2;
/** Table top surface height once assembled, standing on the floor. */
export const TABLE_TOP_Y = FLOOR_Y + TABLE_SIZE.height;

/** Bench leg centres (x, z offsets) on the floor, as Bench.tsx builds them. */
export const BENCH_LEGS: readonly (readonly [number, number])[] = (() => {
  const [tw, , tl] = bench.top;
  const x = tw / 2 - bench.legInset - bench.leg / 2;
  const z = tl / 2 - bench.legInset - bench.leg / 2;
  return [
    [x, bench.offsetZ + z],
    [-x, bench.offsetZ + z],
    [x, bench.offsetZ - z],
    [-x, bench.offsetZ - z],
  ];
})();
