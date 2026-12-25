'use client';

import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { BoxGeometry, Object3D, type BufferGeometry, type Group, type InstancedMesh } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { storyState } from '@/story/storyState';
import { useWoodGrain } from '@/three/materials/woodGrain';
import { bevelledBar } from './bevel';
import { WORKSHOP } from './config';
import {
  createPose,
  partPose,
  TABLE_PARTS,
  type PartKind,
  type Pose,
  type TablePart,
} from './table';
import {
  APRON_PARAMS,
  apronLongUniforms,
  apronShortUniforms,
  BOARD_PARAMS,
  LEG_PARAMS,
  legUniforms,
  projectTopUv,
  sideBoardUniforms,
} from './tableWood';

const tn = WORKSHOP.table.tenon;
const BEVEL = WORKSHOP.bevel;
const BOARD_W = WORKSHOP.plank.size[0];
/** The two side boards (the middle one is the plank, see Plank.tsx). */
const BOARDS = TABLE_PARTS.filter((p) => p.kind === 'board' && p.id !== 'top-middle');
/** Parts drawn as one instanced mesh per kind (same shape and wood): legs and each apron pair. */
const INSTANCED = ['leg', 'apronLong', 'apronShort'] as const satisfies readonly PartKind[];
type InstancedKind = (typeof INSTANCED)[number];
const ofKind = (k: PartKind) => TABLE_PARTS.filter((p) => p.kind === k);
/** One set of uniforms per side board (module level: one table at a time). */
const SIDE_UNIFORMS = [sideBoardUniforms(-1), sideBoardUniforms(1)] as const;
/** Scratch for composing instance matrices (no per-frame allocation). */
const scratch = new Object3D();

/** Apron body plus a tenon at each end, merged into one geometry. */
function apronGeometry(part: TablePart): BufferGeometry {
  const long = part.kind === 'apronLong';
  const [sx, sy, sz] = part.size;
  const bodyLength = (long ? sz : sx) - 2 * tn.length;
  const pieces: BufferGeometry[] = [
    long
      ? bevelledBar([sx, sy, bodyLength], 'z', BEVEL.part, BEVEL.segments)
      : bevelledBar([bodyLength, sy, sz], 'x', BEVEL.part, BEVEL.segments),
  ];
  for (const end of [-1, 1]) {
    const along = end * (bodyLength / 2 + tn.length / 2);
    pieces.push(
      long
        ? new BoxGeometry(tn.thickness, tn.height, tn.length).translate(0, 0, along)
        : new BoxGeometry(tn.length, tn.height, tn.thickness).translate(along, 0, 0),
    );
  }
  // The bars carry uvs and normals only, like the boxes: drop the box uvs' extra index.
  for (const g of pieces) if (g.index) g.copy(g.toNonIndexed());
  const merged = mergeGeometries(pieces, false);
  pieces.forEach((g) => g.dispose());
  return merged;
}

function boardGeometry(part: TablePart): BufferGeometry {
  // Posed by its top face, like the plank; UVs over the whole top for the oil mask.
  const g = bevelledBar(part.size, 'z', BEVEL.part, BEVEL.segments).translate(
    0,
    -part.size[1] / 2,
    0,
  );
  projectTopUv(g, ((part.board ?? 1) - 1) * BOARD_W, 0);
  return g;
}

interface Driven {
  boards: (Group | null)[];
  instanced: Record<InstancedKind, InstancedMesh | null>;
  poses: Map<string, Pose>;
}

function applyParts(d: Driven): void {
  const { explode, lockJoints } = storyState.beats;
  // Before the explode the parts wait out of sight (their arrive poses are off frame anyway).
  const visible = explode > 0 || lockJoints > 0;
  BOARDS.forEach((part, i) => {
    const g = d.boards[i];
    if (!g) return;
    g.visible = visible;
    if (!visible) return;
    const pose = partPose(part, explode, lockJoints, d.poses.get(part.id)!);
    g.position.set(pose.p[0], pose.p[1], pose.p[2]);
    g.rotation.set(pose.r[0], pose.r[1], pose.r[2]);
  });
  for (const kind of INSTANCED) {
    const mesh = d.instanced[kind];
    if (!mesh) continue;
    mesh.visible = visible;
    if (!visible) continue;
    ofKind(kind).forEach((part, i) => {
      const pose = partPose(part, explode, lockJoints, d.poses.get(part.id)!);
      scratch.position.set(pose.p[0], pose.p[1], pose.p[2]);
      scratch.rotation.set(pose.r[0], pose.r[1], pose.r[2]);
      scratch.updateMatrix();
      mesh.setMatrixAt(i, scratch.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  }
}

/**
 * The hero table's other parts: the two side top boards (cut beside the plank in the same log),
 * four aprons with their tenons and four legs (instanced: two draw calls for all of them, plus
 * one per apron pair). Each is a pure function of the explode and lockJoints beats (table.ts).
 */
export function TableParts() {
  const geometries = useMemo(
    () => ({
      boards: BOARDS.map(boardGeometry),
      leg: bevelledBar(ofKind('leg')[0]!.size, 'y', BEVEL.part, BEVEL.segments),
      apronLong: apronGeometry(ofKind('apronLong')[0]!),
      apronShort: apronGeometry(ofKind('apronShort')[0]!),
    }),
    [],
  );
  useEffect(
    () => () => {
      geometries.boards.forEach((g) => g.dispose());
      geometries.leg.dispose();
      geometries.apronLong.dispose();
      geometries.apronShort.dispose();
    },
    [geometries],
  );
  const boardMaterials = [
    useWoodGrain(BOARD_PARAMS, SIDE_UNIFORMS[0]),
    useWoodGrain(BOARD_PARAMS, SIDE_UNIFORMS[1]),
  ];
  const instancedMaterials = {
    leg: useWoodGrain(LEG_PARAMS, legUniforms),
    apronLong: useWoodGrain(APRON_PARAMS, apronLongUniforms),
    apronShort: useWoodGrain(APRON_PARAMS, apronShortUniforms),
  };
  const driven = useRef<Driven>({
    boards: [],
    instanced: { leg: null, apronLong: null, apronShort: null },
    poses: new Map(TABLE_PARTS.map((p) => [p.id, createPose()])),
  });
  useFrame(() => applyParts(driven.current));
  return (
    <>
      {BOARDS.map((part, i) => (
        <group
          key={part.id}
          ref={(g) => {
            driven.current.boards[i] = g;
          }}
          visible={false}
        >
          <mesh
            geometry={geometries.boards[i]}
            material={boardMaterials[(part.board ?? 0) < 1 ? 0 : 1]}
            castShadow
            receiveShadow
            name={part.id}
          />
        </group>
      ))}
      {INSTANCED.map((kind) => (
        <instancedMesh
          key={kind}
          ref={(m) => {
            driven.current.instanced[kind] = m;
          }}
          args={[geometries[kind], instancedMaterials[kind], ofKind(kind).length]}
          visible={false}
          frustumCulled={false}
          castShadow
          receiveShadow
          name={kind}
        />
      ))}
    </>
  );
}
