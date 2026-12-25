'use client';

import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { Color, Object3D, Vector3, type DirectionalLight, type HemisphereLight } from 'three';
import { storyState } from '@/story/storyState';
import { GRAIN_SURFACE } from '@/story/timeline';
import { GRAIN } from './config';

/** Distance (m) from the wood to the key light along its direction (only the direction matters). */
const KEY_DISTANCE = 3;

const l = GRAIN.light;
const target = new Object3D();
target.position.set(...GRAIN_SURFACE);
const keyPosition = new Vector3(...l.direction).normalize().multiplyScalar(KEY_DISTANCE);
keyPosition.add(target.position);
const dawn = new Color(l.dawn);
const tungsten = new Color(l.tungsten);
const fillCold = new Color(l.fillSky);
const fillWarm = new Color(l.fillSkyWarm);
const smooth = (t: number) => t * t * (3 - 2 * t);

/**
 * The macro light: a low raking key and a soft fill on the wood, shared by the forest and the
 * workshop (it lives outside both world roots), so the grain is lit identically on both sides of
 * the hand-over. Never hidden (a light count change recompiles every material), only dimmed to 0.
 * Its colour warms from dawn blue to tungsten amber through the grain tunnel.
 */
export function MacroLight() {
  const key = useRef<DirectionalLight>(null);
  const fill = useRef<HemisphereLight>(null);
  useFrame(() => {
    const g = storyState.scenes.grain;
    const on = smooth(g.macroLight);
    const warm = smooth(g.warmth);
    if (key.current) {
      key.current.intensity = l.intensity * on;
      key.current.color.copy(dawn).lerp(tungsten, warm);
    }
    if (fill.current) {
      fill.current.intensity = l.fillIntensity * on;
      fill.current.color.copy(fillCold).lerp(fillWarm, warm);
    }
  });
  return (
    <>
      <primitive object={target} />
      <directionalLight ref={key} position={keyPosition} target={target} intensity={0} />
      <hemisphereLight ref={fill} args={[l.fillSky, l.fillGround, 0]} />
    </>
  );
}
