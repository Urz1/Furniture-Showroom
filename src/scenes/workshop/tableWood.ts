/**
 * Wood for the hero table. Every part is cut from the one virtual log the camera has followed:
 * each part's uniforms share every uniform object with grainWoodUniforms (species, colours, macro
 * detail, oil mask) except its own placement in the log (uWoodMatrix), slice angle and oil
 * amount. The middle top board IS the plank and uses grainWoodUniforms itself.
 */
import { Matrix4, type BufferGeometry } from 'three';
import { GRAIN_WOOD_PARAMS, grainWoodUniforms } from '@/scenes/grain/grainWood';
import type { WoodGrainParams, WoodUniforms } from '@/three/materials/woodGrain';
import { WORKSHOP } from './config';
import { LONG_PIECE_Z, TABLE_SIZE } from './layout';
import { TOP_DEPTH } from './table';

const BOARD_W = WORKSHOP.plank.size[0];

/** Where (m) the legs and aprons sit in the log, off the pith so their faces show long grain. */
const LEG_IN_LOG = [0.19, 0, 0.13] as const;
const APRON_IN_LOG = [0.24, -0.08, 0] as const;

interface Derived {
  matrix?: Matrix4;
  slice: number;
  /** Own oil amount (parts the cloth does not reach), or share the top's. */
  ownOil: boolean;
}

function derive({ matrix, slice, ownOil }: Derived): WoodUniforms {
  return {
    ...grainWoodUniforms,
    // The dry/oiled photo pair belongs to the table top only (OilPair.tsx); the top boards that
    // share it put the shared uniform back (sideBoardUniforms).
    uTopPairMix: { value: 0 },
    uWoodMatrix: { value: matrix ?? new Matrix4() },
    uSliceRotation: { value: slice },
    // Own oil amount and an all-over mask (the cloth's mask maps only the top's UVs).
    ...(ownOil
      ? { uOiled: { value: 0 }, uOilMask: { value: grainWoodUniforms.uOilMask.value } }
      : {}),
  };
}

/** Params for a part (module constants: useWoodGrain re-applies them when identity changes). */
const params = (slice: number): WoodGrainParams => ({ ...GRAIN_WOOD_PARAMS, sliceRotation: slice });
export const BOARD_PARAMS = params(1);
export const LEG_PARAMS = params(0);
export const APRON_PARAMS = params(1);

/**
 * Side top boards: cut right beside the plank in the log, so the figure runs on across the glue
 * line. They share the plank's animated slice and the top's oil.
 */
export function sideBoardUniforms(side: number): WoodUniforms {
  const u = derive({
    matrix: new Matrix4().makeTranslation(side * BOARD_W, 0, LONG_PIECE_Z),
    slice: 1,
    ownOil: false,
  });
  // The top boards follow the plank's slice exactly (it is already at 1 by the workshop).
  u.uSliceRotation = grainWoodUniforms.uSliceRotation;
  u.uTopPairMix = grainWoodUniforms.uTopPairMix;
  return u;
}

/** The offcut left on the bench: the plank's wood, never oiled. */
export const offcutUniforms = (() => {
  const u = derive({ slice: 0, ownOil: true });
  u.uWoodMatrix = grainWoodUniforms.uWoodMatrix;
  u.uSliceRotation = grainWoodUniforms.uSliceRotation;
  return u;
})();

/** Legs: log axis along y (slice 0), off the pith. */
export const legUniforms = derive({
  matrix: new Matrix4().makeTranslation(...LEG_IN_LOG),
  slice: 0,
  ownOil: true,
});

/** Quarter turn about z: a part whose face looks along x reads the log like a plank's top. */
const FACE_X_UP = new Matrix4().makeRotationZ(Math.PI / 2);

/** Long aprons (along z, face along x): plank grain like the top. */
export const apronLongUniforms = derive({
  matrix: new Matrix4().makeTranslation(...APRON_IN_LOG).multiply(FACE_X_UP),
  slice: 1,
  ownOil: true,
});

/** Short aprons (along x, face along z): the log turned a quarter so its grain runs along x. */
export const apronShortUniforms = derive({
  matrix: new Matrix4()
    .makeTranslation(...APRON_IN_LOG)
    .multiply(FACE_X_UP)
    .multiply(new Matrix4().makeRotationY(Math.PI / 2)),
  slice: 1,
  ownOil: true,
});

/** Legs and aprons: the cloth never reaches them, but they are finished along with the top. */
export const FRAME_UNIFORMS: readonly WoodUniforms[] = [
  legUniforms,
  apronLongUniforms,
  apronShortUniforms,
];

/**
 * Projects a top board's UVs from above onto the whole table top (u across, v along), so one oil
 * mask covers all three boards seamlessly. `offsetX/Z` take the geometry's own coordinates to
 * table-top coordinates (centre 0).
 */
export function projectTopUv(geometry: BufferGeometry, offsetX: number, offsetZ: number): void {
  const pos = geometry.getAttribute('position');
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(
      i,
      (pos.getX(i) + offsetX) / TOP_DEPTH + 0.5,
      (pos.getZ(i) + offsetZ) / TABLE_SIZE.length + 0.5,
    );
  }
  uv.needsUpdate = true;
}
