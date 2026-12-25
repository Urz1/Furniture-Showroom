'use client';

import { RoundedBox } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { CylinderGeometry, type Group, type Mesh } from 'three';
import { storyState } from '@/story/storyState';
import { debugStats } from '@/three/debugStats';
import { WORKSHOP } from './config';
import { PLANK_REST_TOP_Y, CUT_Z } from './layout';
import { sawX } from './motion';

const s = WORKSHOP.saw;
/** Blade centre height above the plank top while cutting: the blade dips this far into the board. */
const BLADE_DEPTH = WORKSHOP.plank.size[1] + 0.008;

/** Toothed blade outline: a cylinder whose rim vertices alternate in and out. */
function bladeGeometry(): CylinderGeometry {
  const g = new CylinderGeometry(
    s.blade.radius,
    s.blade.radius,
    s.blade.thickness,
    s.blade.teeth * 2,
  );
  const pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (r < s.blade.radius * 0.99) continue;
    const a = Math.atan2(z, x);
    const tooth = Math.round(((a + Math.PI) / (2 * Math.PI)) * s.blade.teeth * 2) % 2;
    const k = tooth ? 1 : 0.93;
    pos.setXYZ(i, x * k, pos.getY(i), z * k);
  }
  g.rotateX(Math.PI / 2); // blade plane = xy (it cuts along x)
  g.computeVertexNormals();
  return g;
}

function applySaw(saw: Group | null, blade: Mesh | null): void {
  if (!saw || !blade) return;
  const beat = storyState.beats.saw;
  const x = sawX(beat);
  saw.position.x = x;
  debugStats.bladeX = x;
  // Lowered into the cut while sawing; parked a little above the board before and after.
  const engaged = beat > 0 && beat < 1 ? 1 : 0;
  saw.position.y = PLANK_REST_TOP_Y + s.blade.radius - BLADE_DEPTH + (1 - engaged) * s.lift;
  // Spin follows travel, so the blade turns exactly as much as you scroll.
  blade.rotation.z = (s.travel[0] - x) * s.spinPerMetre;
}

/** Circular saw on a guide rail across the plank; its position IS the saw beat. */
export function Saw() {
  const group = useRef<Group>(null);
  const blade = useRef<Mesh>(null);
  const geometry = useMemo(() => bladeGeometry(), []);
  // Reflections come from the set's photo (the workshop world's environment).
  const metal = { envMapIntensity: WORKSHOP.env.metalIntensity };
  useEffect(() => () => geometry.dispose(), [geometry]);
  useFrame(() => applySaw(group.current, blade.current));
  return (
    <>
      <mesh
        position={[0, PLANK_REST_TOP_Y + s.rail[1] / 2, CUT_Z - s.rail[2] / 2 - s.railGap]}
        castShadow
        receiveShadow
      >
        <boxGeometry args={s.rail} />
        <meshStandardMaterial color={s.railColour} metalness={0.7} roughness={0.35} {...metal} />
      </mesh>
      <group ref={group} position-z={CUT_Z}>
        <mesh ref={blade} geometry={geometry} castShadow>
          <meshStandardMaterial
            color={s.blade.colour}
            metalness={s.blade.metalness}
            roughness={s.blade.roughness}
            {...metal}
          />
        </mesh>
        <RoundedBox
          args={[...s.housing]}
          radius={s.housingRadius}
          position={[0, s.blade.radius * 0.55, -s.housing[2] / 2 - s.housingGap]}
          castShadow
        >
          <meshStandardMaterial
            color={s.housingColour}
            metalness={s.housingMetalness}
            roughness={s.housingRoughness}
            {...metal}
          />
        </RoundedBox>
      </group>
    </>
  );
}
