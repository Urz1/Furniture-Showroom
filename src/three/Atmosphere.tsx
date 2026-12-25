'use client';

import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { Color, FogExp2, type AmbientLight, type DirectionalLight, type Mesh } from 'three';
import { currentAtmosphere, sampleAtmosphere } from '@/story/atmosphere';
import { storyState } from '@/story/storyState';
import { PLACEHOLDER_LIGHTS } from '@/story/timeline';

/** Below this placeholder weight the grey ground is hidden (it would show through the forest floor). */
const GROUND_VISIBLE_WEIGHT = 0.5;

const sample = currentAtmosphere;

/**
 * Background colour, fog and the Stage 1 placeholder lighting, all driven by ATMOSPHERE in
 * timeline.ts. Placeholder lights fade out where a real scene brings its own light (the forest).
 */
export function Atmosphere() {
  const get = useThree((s) => s.get);
  const ambient = useRef<AmbientLight>(null);
  const sun = useRef<DirectionalLight>(null);
  const ground = useRef<Mesh>(null);

  useEffect(() => {
    const scene = get().scene;
    const background = new Color(PLACEHOLDER_LIGHTS.background);
    const fog = new FogExp2(PLACEHOLDER_LIGHTS.background, 0);
    scene.background = background;
    scene.fog = fog;
    return () => {
      scene.background = null;
      scene.fog = null;
    };
  }, [get]);

  useFrame(({ scene: s }) => {
    sampleAtmosphere(storyState.progress, sample);
    if (s.background instanceof Color) s.background.copy(sample.background);
    if (s.fog instanceof FogExp2) {
      s.fog.color.copy(sample.fog);
      // Exp2 fog: thinning density by the portrait fit's extra distance keeps the same look.
      s.fog.density = sample.fogDensity / storyState.camera.fitDistance;
    }
    const w = sample.placeholder;
    if (ambient.current) ambient.current.intensity = PLACEHOLDER_LIGHTS.ambient * w;
    if (sun.current) sun.current.intensity = PLACEHOLDER_LIGHTS.sun.intensity * w;
    if (ground.current) ground.current.visible = w > GROUND_VISIBLE_WEIGHT;
  });

  return (
    <>
      <ambientLight ref={ambient} intensity={0} />
      <directionalLight ref={sun} intensity={0} position={PLACEHOLDER_LIGHTS.sun.position} />
      <mesh ref={ground} rotation-x={-Math.PI / 2} visible={false}>
        <planeGeometry args={[PLACEHOLDER_LIGHTS.ground.size, PLACEHOLDER_LIGHTS.ground.size]} />
        <meshStandardMaterial color={PLACEHOLDER_LIGHTS.ground.color} roughness={1} />
      </mesh>
    </>
  );
}
