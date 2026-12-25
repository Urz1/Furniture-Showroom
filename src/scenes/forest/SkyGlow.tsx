'use client';

import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  BackSide,
  Color,
  FogExp2,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  type Mesh,
} from 'three';
import { storyState } from '@/story/storyState';
import { FOREST } from './config';
import { fogGlowParsGlsl, fogGlowUniforms, toOutputColour } from './fogGlow';

const sunDir = new Vector3(...FOREST.light.sunDirection).normalize();

/** Sphere segments; the gradient is smooth, so a coarse dome is enough. */
const DOME_SEGMENTS = 32;

const vertexShader = /* glsl */ `
varying vec3 vView;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vView = mv.xyz;
  gl_Position = projectionMatrix * mv;
  // Pin the dome to the far plane so it never hides anything.
  gl_Position.z = gl_Position.w;
}
`;

const fragmentShader = /* glsl */ `
uniform vec3 uFog;
${fogGlowParsGlsl}
varying vec3 vView;
void main() {
  // Same in-scattering as the fog on every forest material, so fully fogged trunks and floor
  // match the sky exactly; only the glow toward the sun varies.
  gl_FragColor = vec4(fr_fogColour(uFog, vView), 1.0);
}
`;

/**
 * Sky behind the forest: fog colour that brightens toward the low sun. Distant trunks fade to the
 * fog colour, so they stand as soft silhouettes against the glow: "cold light through the trunks".
 */
export function SkyGlow() {
  const l = FOREST.light;
  const ref = useRef<Mesh>(null);
  const geometry = useMemo(
    () => new SphereGeometry(l.domeRadius, DOME_SEGMENTS, DOME_SEGMENTS / 2),
    [l.domeRadius],
  );
  const material = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader,
        fragmentShader,
        uniforms: { uFog: { value: new Color() }, ...fogGlowUniforms },
        side: BackSide,
        depthWrite: false,
        fog: false,
      }),
    [],
  );
  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material],
  );

  useFrame(({ scene, camera }) => {
    const mesh = ref.current;
    if (!mesh) return;
    mesh.position.copy(camera.position);
    const u = (mesh.material as ShaderMaterial).uniforms;
    if (scene.fog instanceof FogExp2) toOutputColour(scene.fog.color, u.uFog!.value as Color);
    // Shared by every forest material's fog: sun direction in view space, glow rising with the light.
    camera.updateMatrixWorld();
    fogGlowUniforms.uSunView.value.copy(sunDir).transformDirection(camera.matrixWorldInverse);
    fogGlowUniforms.uViewUp.value.set(0, 1, 0).transformDirection(camera.matrixWorldInverse);
    fogGlowUniforms.uCamY.value = camera.position.y;
    const rise = storyState.beats.forestWalk;
    fogGlowUniforms.uGlowStrength.value =
      l.glowStrength[0] + (l.glowStrength[1] - l.glowStrength[0]) * rise;
  });

  return (
    <mesh
      ref={ref}
      geometry={geometry}
      material={material}
      renderOrder={-1}
      frustumCulled={false}
    />
  );
}
