/**
 * Procedural trunk mesh: a tapered tube on a slightly bent spine, with a buttressed root flare,
 * coarse bark ridges and an oval cross-section. Built once per variant at load; deterministic.
 */
import { BufferGeometry, Float32BufferAttribute } from 'three';
import { FOREST } from './config';
import { createRandom } from './layout';

/** Reference size of instanced variants; instances scale from this (see Trees.tsx). */
export const TRUNK_REFERENCE = { radius: 0.25, height: 17 } as const;

export interface TrunkOptions {
  radius: number;
  height: number;
  seed: number;
  /** Segments around the trunk; defaults to FOREST.trunk.radialSegments. */
  radialSegments?: number;
}

/** Seeded random shape parameters of one trunk (drawn in a fixed order, so seeds are stable). */
export function trunkShape(seed: number) {
  const rand = createRandom(seed);
  return {
    bendAngle: rand() * Math.PI * 2,
    bend: FOREST.trunk.bend * (0.4 + 0.6 * rand()),
    wiggle: rand() * Math.PI * 2,
    rootPhase: rand() * Math.PI * 2,
    ridgePhase: rand() * Math.PI * 2,
    ovalAngle: rand() * Math.PI,
  };
}

/** The trunk's bent axis in xz at height y (object space): where its pith, the ring centre, is. */
export function trunkSpine(
  shape: ReturnType<typeof trunkShape>,
  height: number,
  y: number,
): [x: number, z: number] {
  const yn = Math.max(0, y) / height;
  return [
    Math.cos(shape.bendAngle) * shape.bend * yn * yn + 0.04 * Math.sin(y * 0.9 + shape.wiggle),
    Math.sin(shape.bendAngle) * shape.bend * yn * yn + 0.04 * Math.cos(y * 0.7 + shape.wiggle),
  ];
}

export function createTrunkGeometry({
  radius,
  height,
  seed,
  radialSegments,
}: TrunkOptions): BufferGeometry {
  const t = FOREST.trunk;
  const shape = trunkShape(seed);
  const { rootPhase, ridgePhase, ovalAngle } = shape;
  const radial = radialSegments ?? t.radialSegments;
  const rows = t.heightSegments;

  const positions = new Float32Array((rows + 1) * radial * 3);
  let o = 0;
  for (let j = 0; j <= rows; j++) {
    // Rows bunch toward the base, where the camera sees the trunk up close.
    const v = j / rows;
    const y = Math.pow(v, 1.6) * (height + t.sink) - t.sink;
    const [spineX, spineZ] = trunkSpine(shape, height, y);
    const flareFade = Math.exp(-Math.max(0, y) / t.flareHeight);
    const taper = Math.max(0.2, 1 - t.taper * Math.max(0, y));
    for (let i = 0; i < radial; i++) {
      const a = (i / radial) * Math.PI * 2;
      const roots = Math.pow(Math.max(0, Math.cos(t.roots * a + rootPhase)), 2);
      const flare = 1 + t.flare * flareFade * (0.45 + 0.55 * roots);
      const ridge = 1 + t.ridgeDepth * Math.sin(t.ridges * a + ridgePhase + y * 0.35);
      const oval = 1 + t.ovality * Math.cos(2 * (a - ovalAngle));
      const r = radius * taper * flare * ridge * oval;
      positions[o++] = spineX + Math.cos(a) * r;
      positions[o++] = y;
      positions[o++] = spineZ + Math.sin(a) * r;
    }
  }

  // Indexed, with the seam column wrapping to the first, so normals are smooth all the way round.
  const index: number[] = [];
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < radial; i++) {
      const a = j * radial + i;
      const b = j * radial + ((i + 1) % radial);
      const c = a + radial;
      const d = b + radial;
      index.push(a, c, b, b, c, d);
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  geometry.userData.radialSegments = radial;
  return geometry;
}

/** Where a horizontal cut at height y meets a trunk mesh: one rim point per column, xz. */
export type TrunkSection = [x: number, z: number][];

/**
 * Exact cross-section of a trunk mesh at height y: each column's edge is interpolated between the
 * two rows around y, so a cap built on these points meets the bark with no gap.
 */
export function trunkSection(geometry: BufferGeometry, y: number): TrunkSection {
  const radial = geometry.userData.radialSegments as number;
  const pos = geometry.getAttribute('position');
  const rows = pos.count / radial;
  let j = 0;
  while (j < rows - 2 && pos.getY((j + 1) * radial) < y) j++;
  const y0 = pos.getY(j * radial);
  const y1 = pos.getY((j + 1) * radial);
  const f = Math.min(Math.max((y - y0) / (y1 - y0), 0), 1);
  const rim: TrunkSection = [];
  for (let i = 0; i < radial; i++) {
    const a = j * radial + i;
    const b = a + radial;
    const x = pos.getX(a) + (pos.getX(b) - pos.getX(a)) * f;
    const z = pos.getZ(a) + (pos.getZ(b) - pos.getZ(a)) * f;
    rim.push([x, z]);
  }
  return rim;
}
