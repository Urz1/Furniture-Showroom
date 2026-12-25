'use client';

import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type { Mesh } from 'three';
import { currentAtmosphere } from './atmosphere';
import type { Vec3 } from './timeline';

/** Placeholders hide where a real scene owns the look (ATMOSPHERE placeholder weight below this). */
const VISIBLE_WEIGHT = 0.5;

/** Grey stand-in for a scene (Stage 1 only). JSX geometry/material: R3F disposes it on unmount. */
export function PlaceholderBox({
  position,
  size,
  color,
}: {
  position: Vec3;
  size: Vec3;
  color: string;
}) {
  const ref = useRef<Mesh>(null);
  useFrame(() => {
    if (ref.current) ref.current.visible = currentAtmosphere.placeholder > VISIBLE_WEIGHT;
  });
  return (
    <mesh ref={ref} position={position} castShadow receiveShadow visible={false}>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} roughness={0.85} />
    </mesh>
  );
}
