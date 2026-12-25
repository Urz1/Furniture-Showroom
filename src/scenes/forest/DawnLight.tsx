'use client';

import { Environment, Lightformer } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { Object3D, Vector3, type DirectionalLight, type HemisphereLight } from 'three';
import { GRAIN } from '@/scenes/grain/config';
import { storyState } from '@/story/storyState';
import { renderStats } from '@/three/post/worlds';
import { FOREST } from './config';

/** Environment cube size (px). The forest's ambient is soft, so a tiny map is enough. */
const ENV_RESOLUTION = 64;
/** Distance (m) from the shadow box centre to the sun light, along the sun direction. */
const SUN_DISTANCE = 30;
/** Lightformer placement in the environment scene (m from its centre). */
const ENV_LAYOUT = {
  zenith: { y: 10, scale: 30 },
  band: { distance: 10, scale: [16, 2.5] as const, intensity: 3 },
  ground: { y: -6, scale: 30, intensity: 0.4 },
} as const;

const sunDir = new Vector3(...FOREST.light.sunDirection).normalize();
/** Scratch vector for the per-frame shadow box follow. */
const ahead = new Vector3();
/** The sun's target; one forest exists at a time, so it lives at module level (no per-frame alloc). */
const sunTarget = new Object3D();

/**
 * Dawn light: a soft environment built from Lightformers (no HDRI download), one low backlighting
 * sun whose shadow box follows the walk, and the light coming up across beats.forestWalk.
 */
export function DawnLight({ shadows }: { shadows: boolean }) {
  const l = FOREST.light;
  const sun = useRef<DirectionalLight>(null);
  const fill = useRef<HemisphereLight>(null);
  const bandPos = useMemo(
    () => sunDir.clone().setY(0.12).normalize().multiplyScalar(ENV_LAYOUT.band.distance),
    [],
  );

  useEffect(() => {
    const light = sun.current;
    if (!light) return;
    const cam = light.shadow.camera;
    cam.left = -l.shadowExtent;
    cam.right = l.shadowExtent;
    cam.top = l.shadowExtent;
    cam.bottom = -l.shadowExtent;
    cam.near = 1;
    cam.far = SUN_DISTANCE * 2;
    cam.updateProjectionMatrix();
  }, [l.shadowExtent]);

  useFrame(({ scene, camera }) => {
    const light = sun.current;
    if (!light) return;
    const rise = storyState.beats.forestWalk;
    // Stage 4: the dawn light dims to a faint floor as the camera dives into the wood (the macro
    // light takes over), and the environment goes out as the grain wipes to the workshop, which
    // shares this scene's environment slot.
    const d = storyState.scenes.grain.forestDim;
    const dim = 1 - (1 - GRAIN.forestFloor) * d * d * (3 - 2 * d);
    light.intensity = (l.sunIntensity[0] + (l.sunIntensity[1] - l.sunIntensity[0]) * rise) * dim;
    if (fill.current)
      fill.current.intensity =
        (l.fillIntensity[0] + (l.fillIntensity[1] - l.fillIntensity[0]) * rise) * dim;
    scene.environmentIntensity =
      (l.environmentIntensity[0] + (l.environmentIntensity[1] - l.environmentIntensity[0]) * rise) *
      dim *
      (1 - renderStats.mask);
    // Shadow box centred a little ahead of the camera, so shadows exist only near the path.
    camera.getWorldDirection(ahead);
    ahead.y = 0;
    ahead.normalize().multiplyScalar(l.shadowLead).add(camera.position);
    ahead.y = 0;
    sunTarget.position.copy(ahead);
    light.position.copy(ahead).addScaledVector(sunDir, SUN_DISTANCE);
    sunTarget.updateMatrixWorld();
  });

  return (
    <>
      <Environment resolution={ENV_RESOLUTION} frames={1}>
        <color attach="background" args={[l.skyHorizon]} />
        <Lightformer
          form="rect"
          color={l.skyZenith}
          intensity={1}
          position={[0, ENV_LAYOUT.zenith.y, 0]}
          rotation-x={Math.PI / 2}
          scale={ENV_LAYOUT.zenith.scale}
        />
        <Lightformer
          form="rect"
          color={l.sunBand}
          intensity={ENV_LAYOUT.band.intensity}
          position={bandPos.toArray()}
          scale={[...ENV_LAYOUT.band.scale, 1]}
          target={[0, 0, 0]}
        />
        <Lightformer
          form="rect"
          color={l.groundBounce}
          intensity={ENV_LAYOUT.ground.intensity}
          position={[0, ENV_LAYOUT.ground.y, 0]}
          rotation-x={-Math.PI / 2}
          scale={ENV_LAYOUT.ground.scale}
        />
      </Environment>
      <hemisphereLight ref={fill} args={[l.fillSky, l.fillGround, l.fillIntensity[0]]} />
      <primitive object={sunTarget} />
      <directionalLight
        ref={sun}
        color={l.sunColour}
        intensity={l.sunIntensity[0]}
        target={sunTarget}
        castShadow={shadows}
        shadow-mapSize-width={l.shadowMapSize}
        shadow-mapSize-height={l.shadowMapSize}
        shadow-bias={l.shadowBias}
        shadow-normalBias={l.shadowNormalBias}
        shadow-radius={l.shadowRadius}
      />
    </>
  );
}
