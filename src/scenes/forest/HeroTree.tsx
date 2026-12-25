'use client';

import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { BufferGeometry, Float32BufferAttribute, type Mesh } from 'three';
import { GRAIN_WOOD_PARAMS, grainWoodUniforms } from '@/scenes/grain/grainWood';
import { storyState } from '@/story/storyState';
import { useWoodGrain } from '@/three/materials/woodGrain';
import { createBarkMaterial, createFellDepthMaterial, createFellUniforms } from './barkMaterial';
import { FOREST, type ForestTierConfig } from './config';
import { groundHeight } from './layout';
import { createTrunkGeometry, trunkSection, trunkShape, trunkSpine } from './trunkGeometry';

/** Above this fell amount the dissolving trunk stops writing depth (mist behind shows through). */
const DEPTH_WRITE_FELL = 0.5;

const smooth = (t: number) => t * t * (3 - 2 * t);

/**
 * Flat annulus (or disc when inner = 0) at y = 0 between two scaled copies of a rim, around the
 * origin (the pith). Normals up, uv = xz, so the wood shader's oil mask has coordinates.
 */
function ringGeometry(rim: [number, number][], inner: number, outer: number): BufferGeometry {
  const n = rim.length;
  const pos: number[] = [];
  const index: number[] = [];
  if (inner === 0) {
    pos.push(0, 0, 0);
    for (const [x, z] of rim) pos.push(x * outer, 0, z * outer);
    for (let i = 0; i < n; i++) index.push(0, 1 + ((i + 1) % n), 1 + i);
  } else {
    for (const [x, z] of rim) pos.push(x * inner, 0, z * inner, x * outer, 0, z * outer);
    for (let i = 0; i < n; i++) {
      const a = 2 * i;
      const b = 2 * ((i + 1) % n);
      index.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  const uv = new Float32Array((pos.length / 3) * 2);
  for (let i = 0; i < pos.length / 3; i++) {
    uv[2 * i] = pos[3 * i]!;
    uv[2 * i + 1] = pos[3 * i + 2]!;
  }
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  const normals = new Float32Array(pos.length);
  for (let i = 1; i < normals.length; i += 3) normals[i] = 1;
  g.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  g.setIndex(index);
  g.computeBoundingSphere();
  return g;
}

/** Drives the dissolve from the story state (a helper, so render-time objects stay untouched). */
function applyFell(
  parts: { fell: ReturnType<typeof createFellUniforms>; upper: { depthWrite: boolean } },
  upper: Mesh | null,
): void {
  const f = smooth(storyState.scenes.grain.fell);
  parts.fell.uFell.value = f;
  parts.upper.depthWrite = f < DEPTH_WRITE_FELL;
  if (upper) upper.visible = f < 1;
}

/**
 * The tree the walk stops at. Drawn as a stump and an upper trunk sharing one mesh; on the felling
 * (storyState.scenes.grain.fell) the upper trunk dissolves into the mist from the top down,
 * leaving the cut end: wood rings (the shared grain uniforms) inside a thin bark ring.
 */
export function HeroTree({ tier }: { tier: ForestTierConfig }) {
  const h = FOREST.hero;
  const y = groundHeight(h.x, h.z);
  const upperRef = useRef<Mesh>(null);

  const parts = useMemo(() => {
    const seed = FOREST.seed + h.seedOffset;
    const trunk = createTrunkGeometry({
      radius: h.radius,
      height: h.height,
      seed,
      radialSegments: h.radialSegments,
    });
    const [px, pz] = trunkSpine(trunkShape(seed), h.height, h.cutHeight);
    // Rim relative to the pith, so the cap's local origin is the ring centre.
    const rim = trunkSection(trunk, h.cutHeight).map(
      ([x, z]) => [x - px, z - pz] as [number, number],
    );
    const fell = createFellUniforms(h.cutHeight, h.height);
    return {
      trunk,
      pith: [px, h.cutHeight, pz] as const,
      woodCap: ringGeometry(rim, 0, h.woodFraction),
      barkRing: ringGeometry(rim, h.woodFraction, 1),
      fell,
      stump: createBarkMaterial(tier.detail, { uniforms: fell, part: 'stump' }),
      upper: createBarkMaterial(tier.detail, { uniforms: fell, part: 'upper' }),
      stumpDepth: createFellDepthMaterial(fell, 'stump'),
      upperDepth: createFellDepthMaterial(fell, 'upper'),
      ringBark: createBarkMaterial(tier.detail),
    };
  }, [
    h.radius,
    h.height,
    h.seedOffset,
    h.radialSegments,
    h.cutHeight,
    h.woodFraction,
    tier.detail,
  ]);
  const wood = useWoodGrain(GRAIN_WOOD_PARAMS, grainWoodUniforms);

  useEffect(
    () => () => {
      for (const d of [
        parts.trunk,
        parts.woodCap,
        parts.barkRing,
        parts.stump,
        parts.upper,
        parts.stumpDepth,
        parts.upperDepth,
        parts.ringBark,
      ])
        d.dispose();
    },
    [parts],
  );

  useFrame(() => applyFell(parts, upperRef.current));

  return (
    <group position={[h.x, y, h.z]}>
      <mesh
        geometry={parts.trunk}
        material={parts.stump}
        customDepthMaterial={parts.stumpDepth}
        castShadow
        receiveShadow
      />
      {/* Drawn before the mist (renderOrder -1), so mist in front still blends over it. */}
      <mesh
        ref={upperRef}
        geometry={parts.trunk}
        material={parts.upper}
        customDepthMaterial={parts.upperDepth}
        renderOrder={-1}
        castShadow
        receiveShadow
      />
      <group position={parts.pith}>
        <mesh geometry={parts.woodCap} material={wood} receiveShadow />
        <mesh geometry={parts.barkRing} material={parts.ringBark} receiveShadow />
      </group>
    </group>
  );
}
