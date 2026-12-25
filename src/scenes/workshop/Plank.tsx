'use client';

import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import type { BufferGeometry, Group, Mesh } from 'three';
import { GRAIN_WOOD_PARAMS, grainFocus, grainWoodUniforms } from '@/scenes/grain/grainWood';
import { storyState } from '@/story/storyState';
import { createKerfUniforms, useWoodGrain, type KerfUniforms } from '@/three/materials/woodGrain';
import { heroSurface } from '@/three/post/worlds';
import { bevelledBar } from './bevel';
import { WORKSHOP } from './config';
import { CUT_Z, LONG_PIECE_Z, PLANK_Z0, PLANK_Z1 } from './layout';
import { plankDropOffset, sawX } from './motion';
import { createPose, HERO_BOARD, partPose, type Pose } from './table';
import { offcutUniforms, projectTopUv } from './tableWood';

/** One plank exists at a time, so its kerf uniforms live at module level. */
const kerf = createKerfUniforms(CUT_Z, WORKSHOP.saw.kerfHalf);
const [W, T] = WORKSHOP.plank.size;

/** A piece of the plank between z0 and z1, in plank coordinates (top face at y = 0). */
function piece(z0: number, z1: number): BufferGeometry {
  const b = WORKSHOP.bevel;
  // Long edges eased, the ends (the cut, and the plank's sawn ends) crisp: before the cut the two
  // pieces meet without a groove.
  const g = bevelledBar([W, T, z1 - z0], 'z', b.plank, b.segments);
  g.translate(0, -T / 2, (z0 + z1) / 2);
  return g;
}

/** The offcut drops with the plank and stays on the bench. */
function applyOffcut(offcut: Mesh | null): void {
  if (offcut) offcut.position.y = plankDropOffset(storyState.beats.plankDrop);
}

function applyBoard(pivot: Group | null, k: KerfUniforms, pose: Pose): void {
  if (!pivot) return;
  const { beats } = storyState;
  const explode = beats.explode;
  if (explode > 0 || beats.lockJoints > 0) {
    // The long piece becomes the table's middle board.
    partPose(HERO_BOARD, explode, beats.lockJoints, pose);
    pivot.position.set(pose.p[0], pose.p[1], pose.p[2]);
    pivot.rotation.set(pose.r[0], pose.r[1], pose.r[2]);
    // Lifted off: the cut is done, close the slot so its end face is whole again.
    k.uKerfX.value = Infinity;
  } else {
    pivot.position.set(0, plankDropOffset(beats.plankDrop), LONG_PIECE_Z);
    pivot.rotation.set(0, 0, 0);
    // The kerf follows the blade's leading edge; before the saw starts it is off the board.
    k.uKerfX.value = beats.saw > 0 ? sawX(beats.saw) - WORKSHOP.saw.blade.radius * 0.6 : Infinity;
  }
  pivot.getWorldPosition(grainFocus);
}

/**
 * The plank the grain hands over to is two pieces either side of the cut line: the long piece
 * (HeroBoard: the hero table's middle top board, grainWoodUniforms itself) and a short offcut
 * (same wood, never oiled). Before the cut their top faces meet edge to edge, so it reads as one
 * board. Both keep plank coordinates as object space (the long piece sits in a pivot at its
 * top-face centre), so the grain is exactly the forest's cut face at the hand-over, and moves
 * with them. The long piece lives with the hero table (it goes to the showroom); the offcut stays
 * in the workshop.
 */
export function HeroBoard() {
  const pivot = useRef<Group>(null);
  const top = useRef<Mesh>(null);
  const pose = useMemo(() => createPose(), []);
  const geometry = useMemo(() => {
    const long = piece(PLANK_Z0, CUT_Z);
    // Its UVs address the whole table top, for the oil mask.
    projectTopUv(long, 0, -LONG_PIECE_Z);
    return long;
  }, []);
  const wood = useWoodGrain(GRAIN_WOOD_PARAMS, grainWoodUniforms, kerf);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => {
    const mesh = top.current;
    heroSurface.object = mesh;
    return () => {
      if (heroSurface.object === mesh) heroSurface.object = null;
    };
  }, []);
  useFrame(() => applyBoard(pivot.current, kerf, pose));
  return (
    <group ref={pivot}>
      <mesh
        ref={top}
        geometry={geometry}
        material={wood}
        position-z={-LONG_PIECE_Z}
        castShadow
        receiveShadow
      />
    </group>
  );
}

/** The short offcut left on the bench (see HeroBoard). */
export function Offcut() {
  const offcut = useRef<Mesh>(null);
  const geometry = useMemo(() => piece(CUT_Z, PLANK_Z1), []);
  const wood = useWoodGrain(GRAIN_WOOD_PARAMS, offcutUniforms, kerf);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useFrame(() => applyOffcut(offcut.current));
  return <mesh ref={offcut} geometry={geometry} material={wood} castShadow receiveShadow />;
}
