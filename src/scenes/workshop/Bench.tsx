'use client';

import { useEffect, useMemo } from 'react';
import type { BufferGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  createWoodUniforms,
  useWoodGrain,
  WOOD_PRESETS,
  type WoodGrainParams,
} from '@/three/materials/woodGrain';
import { bevelledBar } from './bevel';
import { WORKSHOP } from './config';
import { BENCH_TOP_Y, FLOOR_Y } from './layout';

const b = WORKSHOP.bench;
/** The bench's own worn oak: a separate virtual log from the story's plank. */
const benchParams: WoodGrainParams = {
  ...WOOD_PRESETS[b.woodPreset],
  seed: b.woodSeed,
  roughnessDry: b.roughness,
  sliceOffset: 0.2,
};
const benchUniforms = createWoodUniforms(benchParams);

const bar = (size: [number, number, number], axis: 'x' | 'y' | 'z') =>
  bevelledBar(size, axis, WORKSHOP.bevel.bench, WORKSHOP.bevel.segments);

/** Legs and stretchers merged into one frame geometry (one draw call, one shadow caster). */
function frameGeometry(): BufferGeometry {
  const [tw, tt, tl] = b.top;
  const legH = b.height - tt;
  const x = tw / 2 - b.legInset - b.leg / 2;
  const z = tl / 2 - b.legInset - b.leg / 2;
  const legY = FLOOR_Y + legH / 2;
  const stretchY = FLOOR_Y + b.stretcherHeight;
  const spanZ = tl - 2 * (b.legInset + b.leg);
  const spanX = tw - 2 * (b.legInset + b.leg);
  const parts: BufferGeometry[] = [];
  for (const [lx, lz] of [
    [x, z],
    [-x, z],
    [x, -z],
    [-x, -z],
  ] as const) {
    parts.push(bar([b.leg, legH, b.leg], 'y').translate(lx, legY, lz));
  }
  for (const side of [-1, 1]) {
    parts.push(bar([b.stretcher, b.stretcher, spanZ], 'z').translate(side * x, stretchY, 0));
  }
  parts.push(bar([spanX, b.stretcher, b.stretcher], 'x').translate(0, stretchY, 0));
  const merged = mergeGeometries(parts, false);
  parts.forEach((g) => g.dispose());
  return merged;
}

/** Workbench: a thick oak top on a frame of four legs with stretchers. */
export function Bench() {
  const wood = useWoodGrain(benchParams, benchUniforms);
  const [tw, tt, tl] = b.top;
  const frame = useMemo(() => frameGeometry(), []);
  const top = useMemo(() => bar([tw, tt, tl], 'z'), [tw, tt, tl]);
  useEffect(
    () => () => {
      frame.dispose();
      top.dispose();
    },
    [frame, top],
  );
  return (
    <group position-z={b.offsetZ}>
      <mesh
        geometry={top}
        position-y={BENCH_TOP_Y - tt / 2}
        material={wood}
        castShadow
        receiveShadow
      />
      <mesh geometry={frame} material={wood} castShadow receiveShadow />
    </group>
  );
}
