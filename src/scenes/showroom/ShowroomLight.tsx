'use client';

import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { Object3D, Vector3, type SpotLight } from 'three';
import { storyState } from '@/story/storyState';
import { GRAIN_SURFACE } from '@/story/timeline';
import { roomMix } from '@/three/post/worlds';
import { INSPECT } from './inspect/config';
import { ROOMS } from './layout';
import { doorwayMix, roomCoordinate } from './walk';

const R = INSPECT.rim;
const OFF = 1e-4;

/** Per-frame scratch (useFrame allocates nothing). */
const work = { away: new Vector3() };

/**
 * The showroom's shared light work. Each room brings its own light (RoomPhoto: the photo's HDR
 * and a window light), so this only:
 * - tells the renderer which room the walk is in and, at a doorway, how far the next room's
 *   picture has taken over (roomMix, crossfaded in StoryRenderer);
 * - draws the soft rim on a hovered or lifted piece: one spot behind and above it as the camera
 *   sees it. Always mounted (at zero when idle), so hovering never changes the light count, which
 *   would recompile every showroom shader on the spot.
 */
export function ShowroomLight() {
  const target = useMemo(() => new Object3D(), []);
  const spot = useRef<SpotLight>(null);

  useFrame(() => {
    doorwayMix(roomCoordinate(storyState.progress), ROOMS.length, roomMix);

    const s = storyState.inspect;
    const light = spot.current;
    if (!light) return;
    // Never hidden (that would change the light count): at zero intensity when idle.
    light.intensity = R.intensity * s.rim;
    if (s.rim < OFF) return;
    // Away from the camera, level: the rim lands on the edges the camera sees against the room.
    const away = work.away.subVectors(s.rimAt, storyState.camera.position);
    away.y = 0;
    if (away.lengthSq() < OFF) away.set(0, 0, -1);
    away.normalize();
    target.position.set(
      s.rimAt.x - GRAIN_SURFACE[0],
      s.rimAt.y - GRAIN_SURFACE[1],
      s.rimAt.z - GRAIN_SURFACE[2],
    );
    target.updateMatrixWorld();
    light.position
      .copy(target.position)
      .addScaledVector(away, R.back)
      .setY(target.position.y + s.rimTop + R.height);
  });

  return (
    <>
      <primitive object={target} />
      <spotLight
        ref={spot}
        target={target}
        color={R.colour}
        intensity={0}
        angle={R.angle}
        penumbra={R.penumbra}
        distance={0}
        decay={2}
      />
    </>
  );
}
