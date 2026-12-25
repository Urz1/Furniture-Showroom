'use client';

import { useEffect, useMemo } from 'react';
import {
  BoxGeometry,
  BufferAttribute,
  Color,
  type BufferGeometry,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { noiseGlsl } from '@/three/materials/woodGrain/glsl/noise.glsl';
import { SHOWROOM } from './config';
import type { Bounds, Opening, RoomPlan, Wall } from './layout';

const r = SHOWROOM.room;
const w = SHOWROOM.windows;
const T = r.wallThickness;

/** A box spanning [x0,x1] x [y0,y1] x [z0,z1]. */
function slab(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) {
  const g = new BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  return g;
}

function merge(parts: BufferGeometry[]): BufferGeometry {
  const g = mergeGeometries(parts)!;
  parts.forEach((p) => p.dispose());
  return g;
}

/** A wall's frame: `u` runs along it (z for side walls, x for back and front), `n` across it. */
interface WallFrame {
  side: boolean;
  u: [number, number];
  n: [number, number];
}

function wallFrame(wall: Wall, b: Bounds): WallFrame {
  switch (wall) {
    case 'left':
      return { side: true, u: [b.z0 - T, b.z1 + T], n: [b.x0 - T, b.x0] };
    case 'right':
      return { side: true, u: [b.z0 - T, b.z1 + T], n: [b.x1, b.x1 + T] };
    case 'back':
      return { side: false, u: [b.x0, b.x1], n: [b.z0 - T, b.z0] };
    case 'front':
      return { side: false, u: [b.x0, b.x1], n: [b.z1, b.z1 + T] };
  }
}

/** A box in a wall's frame: [u0,u1] along it, [y0,y1] up, [n0,n1] across. */
function wallSlab(
  f: WallFrame,
  u0: number,
  u1: number,
  y0: number,
  y1: number,
  n0 = f.n[0],
  n1 = f.n[1],
) {
  return f.side ? slab(n0, n1, y0, y1, u0, u1) : slab(u0, u1, y0, y1, n0, n1);
}

const WALLS: readonly Wall[] = ['left', 'right', 'back', 'front'];

/** Walls and ceiling as thick slabs (they cast the sun's shadow, so light enters only through
 *  the windows), each wall cut around its windows and doorways. One merged geometry. */
function shellGeometry(room: RoomPlan): BufferGeometry {
  const b = room.bounds;
  const parts: BufferGeometry[] = [];
  for (const wall of WALLS) {
    const f = wallFrame(wall, b);
    const holes = room.openings.filter((o) => o.wall === wall).sort((a, c) => a.c - c.c);
    let u = f.u[0];
    for (const o of holes) {
      const a = o.c - o.width / 2;
      const c = o.c + o.width / 2;
      parts.push(wallSlab(f, u, a, b.y0, b.y1));
      if (o.y0 > b.y0) parts.push(wallSlab(f, a, c, b.y0, o.y0));
      parts.push(wallSlab(f, a, c, o.y1, b.y1));
      u = c;
    }
    parts.push(wallSlab(f, u, f.u[1], b.y0, b.y1));
  }
  parts.push(slab(b.x0 - T, b.x1 + T, b.y1, b.y1 + T, b.z0 - T, b.z1 + T));
  return merge(parts);
}

/** Window frames and glazing bars (one upright, `bars` across), one merged geometry. */
function frameGeometry(room: RoomPlan): BufferGeometry | null {
  const parts: BufferGeometry[] = [];
  const f0 = w.frame;
  const bar = w.bar;
  for (const o of room.openings) {
    if (o.kind !== 'window') continue;
    const f = wallFrame(o.wall, room.bounds);
    const a = o.c - o.width / 2;
    const c = o.c + o.width / 2;
    const { y0, y1 } = o;
    parts.push(wallSlab(f, a, c, y0, y0 + f0));
    parts.push(wallSlab(f, a, c, y1 - f0, y1));
    parts.push(wallSlab(f, a, a + f0, y0, y1));
    parts.push(wallSlab(f, c - f0, c, y0, y1));
    // Glazing bars, set in the middle of the wall's depth.
    const m0 = f.n[0] + T * 0.4;
    const m1 = f.n[0] + T * 0.6;
    parts.push(wallSlab(f, o.c - bar / 2, o.c + bar / 2, y0, y1, m0, m1));
    for (let i = 1; i <= w.bars; i++) {
      const y = y0 + ((y1 - y0) * i) / (w.bars + 1);
      parts.push(wallSlab(f, a, c, y - bar / 2, y + bar / 2, m0, m1));
    }
  }
  return parts.length ? merge(parts) : null;
}

/** Doorway linings (jambs and head) and a threshold board over the gap between the rooms'
 *  floors, plus skirting along every wall except across the doorways. */
function trimGeometry(room: RoomPlan): BufferGeometry {
  const b = room.bounds;
  const s = r.skirting;
  const L = SHOWROOM.door.lining;
  const parts: BufferGeometry[] = [];
  for (const o of room.openings) {
    if (o.kind !== 'door') continue;
    const f = wallFrame(o.wall, b);
    const a = o.c - o.width / 2;
    const c = o.c + o.width / 2;
    parts.push(wallSlab(f, a, a + L, o.y0, o.y1));
    parts.push(wallSlab(f, c - L, c, o.y0, o.y1));
    parts.push(wallSlab(f, a, c, o.y1 - L, o.y1));
    parts.push(wallSlab(f, a, c, o.y0 - 0.02, o.y0 + 0.004));
  }
  const inner: Record<Wall, number> = { left: b.x0, right: b.x1, back: b.z0, front: b.z1 };
  for (const wall of WALLS) {
    const f = wallFrame(wall, b);
    const doors: Opening[] = room.openings
      .filter((o) => o.wall === wall && o.kind === 'door')
      .sort((a, c) => a.c - c.c);
    const sign = wall === 'left' || wall === 'back' ? 1 : -1;
    const n0 = inner[wall];
    const n1 = n0 + sign * s.depth;
    const run = f.side ? [b.z0, b.z1] : [b.x0, b.x1];
    let u = run[0]!;
    for (const d of [...doors, null]) {
      const end = d ? d.c - d.width / 2 : run[1]!;
      if (end > u)
        parts.push(wallSlab(f, u, end, b.y0, b.y0 + s.height, Math.min(n0, n1), Math.max(n0, n1)));
      if (d) u = d.c + d.width / 2;
    }
  }
  return merge(parts);
}

/** The garden beyond the glass: a vertical gradient, pale sky over soft green (vertex colours). */
function outsideGeometry(room: RoomPlan): BufferGeometry {
  const o = w.outside;
  const b = room.bounds;
  const side = room.windowsWall === 'left';
  const width = (side ? b.z1 - b.z0 : b.x1 - b.x0) + 4;
  const height = b.y1 - b.y0 + 2;
  const g = new PlaneGeometry(width, height, 1, 8);
  const top = new Color(o.top).multiplyScalar(o.intensity);
  const bottom = new Color(o.bottom).multiplyScalar(o.intensity);
  const pos = g.getAttribute('position');
  const colours = new Float32Array(pos.count * 3);
  const c = new Color();
  for (let i = 0; i < pos.count; i++) {
    const t = pos.getY(i) / height + 0.5;
    c.copy(bottom).lerp(top, Math.pow(t, 0.8));
    colours.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new BufferAttribute(colours, 3));
  const cy = (b.y0 + b.y1) / 2;
  if (side) {
    g.rotateY(Math.PI / 2);
    g.translate(b.x0 - T - o.distance, cy, (b.z0 + b.z1) / 2);
  } else {
    g.translate((b.x0 + b.x1) / 2, cy, b.z0 - T - o.distance);
  }
  return g;
}

/** Pale oak boards along z, each with its own tone, staggered end joints and fine grain. */
function createFloorMaterial(tint: string): MeshStandardMaterial {
  const f = r.floor;
  const m = new MeshStandardMaterial({
    color: new Color(f.colour).multiply(new Color(tint)),
    roughness: f.roughness,
  });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uBoard = { value: f.boardWidth };
    shader.uniforms.uLength = { value: f.boardLength };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vFloorPos;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvFloorPos = (modelMatrix * vec4(position, 1.0)).xyz;',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nuniform float uBoard;\nuniform float uLength;\nvarying vec3 vFloorPos;\n${noiseGlsl}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
float bx = vFloorPos.x / uBoard;
float id = floor(bx);
float bz = vFloorPos.z / uLength + wg_hash11(id * 3.7);
float piece = floor(bz);
float seamX = smoothstep(0.0, 0.02, fract(bx)) * smoothstep(1.0, 0.98, fract(bx));
float seamZ = smoothstep(0.0, 0.004, fract(bz)) * smoothstep(1.0, 0.996, fract(bz));
float tone = 0.9 + 0.18 * wg_hash11(id * 7.1 + piece * 1.3);
float grain = wg_snoise(vec3(vFloorPos.x * 60.0, vFloorPos.z * 1.2 + id * 13.0, piece));
diffuseColor.rgb *= tone * (0.94 + 0.06 * grain) * mix(0.55, 1.0, seamX * seamZ);`,
      );
  };
  m.customProgramCacheKey = () => 'showroomFloor';
  return m;
}

/** One room's shell: floorboards, plaster walls and ceiling, its windows with the garden beyond,
 *  doorway linings and skirting. Everything is built from the room plan and freed on unmount. */
export function Room({ room }: { room: RoomPlan }) {
  const b = room.bounds;
  const geometries = useMemo(
    () => ({
      shell: shellGeometry(room),
      frames: frameGeometry(room),
      trim: trimGeometry(room),
      outside: outsideGeometry(room),
      floor: new PlaneGeometry(b.x1 - b.x0, b.z1 - b.z0),
    }),
    [room, b],
  );
  const mats = useMemo(
    () => ({
      floor: createFloorMaterial(room.kit.floor),
      wall: new MeshStandardMaterial({
        color: new Color(r.wall).multiply(new Color(room.kit.wall)),
        roughness: r.roughness,
      }),
      frame: new MeshStandardMaterial({ color: w.frameColour, roughness: 0.6 }),
      trim: new MeshStandardMaterial({ color: r.skirting.colour, roughness: 0.7 }),
      // The garden is a light source here: unlit, no fog, casts nothing.
      outside: new MeshBasicMaterial({ vertexColors: true, fog: false }),
    }),
    [room],
  );
  useEffect(
    () => () => {
      Object.values(geometries).forEach((g) => g?.dispose());
      Object.values(mats).forEach((m) => m.dispose());
    },
    [geometries, mats],
  );
  return (
    <>
      <mesh
        geometry={geometries.floor}
        material={mats.floor}
        position={[(b.x0 + b.x1) / 2, b.y0, (b.z0 + b.z1) / 2]}
        rotation-x={-Math.PI / 2}
        receiveShadow
      />
      <mesh geometry={geometries.shell} material={mats.wall} castShadow receiveShadow />
      {geometries.frames && (
        <mesh geometry={geometries.frames} material={mats.frame} castShadow receiveShadow />
      )}
      <mesh geometry={geometries.trim} material={mats.trim} castShadow receiveShadow />
      <mesh geometry={geometries.outside} material={mats.outside} />
    </>
  );
}
