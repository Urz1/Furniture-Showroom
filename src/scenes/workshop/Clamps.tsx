'use client';

import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type { Group, Mesh } from 'three';
import { storyState } from '@/story/storyState';
import { WORKSHOP } from './config';
import { BENCH_TOP_Y, PLANK_REST_TOP_Y } from './layout';
import { clampAmount } from './motion';

const c = WORKSHOP.clamps;
/** Gap (m) above the plank the upper jaw starts at before tightening. */
const OPEN_GAP = c.travel;

interface ClampRefs {
  jaws: (Mesh | null)[];
  handles: (Group | null)[];
}

function applyClamps(refs: ClampRefs): void {
  const k = clampAmount(storyState.beats.clamp);
  const y = PLANK_REST_TOP_Y + c.jaw[1] / 2 + OPEN_GAP * (1 - k);
  for (const jaw of refs.jaws) if (jaw) jaw.position.y = y;
  for (const h of refs.handles) {
    if (!h) continue;
    h.position.y = y + c.jaw[1] / 2 + c.handle.length / 2;
    h.rotation.y = c.turns * k;
  }
}

/** Two F-clamps on the far edge of the plank; they tighten on BEATS.clamp. */
export function Clamps() {
  // Reflections come from the set's photo (the workshop world's environment).
  const metal = { envMapIntensity: WORKSHOP.env.metalIntensity };
  const refs = useRef<ClampRefs>({ jaws: [], handles: [] });
  useFrame(() => applyClamps(refs.current));
  const barY = BENCH_TOP_Y - 0.08 + c.bar[1] / 2;
  return (
    <>
      {c.z.map((z, i) => (
        <group key={i} position={[c.x, 0, z]}>
          {/* Bar, fixed lower jaw under the bench top, sliding upper jaw and its handle. */}
          <mesh position={[-c.jaw[0] / 2, barY, 0]} castShadow>
            <boxGeometry args={c.bar} />
            <meshStandardMaterial
              color={c.steel}
              metalness={c.metalness}
              roughness={c.roughness}
              {...metal}
            />
          </mesh>
          <mesh position={[0, BENCH_TOP_Y - 0.08 - c.jaw[1] / 2, 0]} castShadow>
            <boxGeometry args={c.jaw} />
            <meshStandardMaterial
              color={c.steel}
              metalness={c.metalness}
              roughness={c.roughness}
              {...metal}
            />
          </mesh>
          <mesh
            ref={(m) => {
              refs.current.jaws[i] = m;
            }}
            castShadow
          >
            <boxGeometry args={c.jaw} />
            <meshStandardMaterial
              color={c.steel}
              metalness={c.metalness}
              roughness={c.roughness}
              {...metal}
            />
          </mesh>
          <group
            ref={(g) => {
              refs.current.handles[i] = g;
            }}
          >
            <mesh castShadow>
              <cylinderGeometry args={[c.handle.radius, c.handle.radius, c.handle.length, 12]} />
              <meshStandardMaterial color={c.handleColour} roughness={0.6} />
            </mesh>
          </group>
        </group>
      ))}
    </>
  );
}
