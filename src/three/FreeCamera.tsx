'use client';

import { OrbitControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useRef, type ComponentRef } from 'react';
import type { PerspectiveCamera } from 'three';
import { storyState } from '@/story/storyState';

/** Debug free camera. Mirrors its pose into storyState so "Capture from camera" can read it. */
export default function FreeCamera() {
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null);
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  useFrame(() => {
    storyState.camera.position.copy(camera.position);
    if (controls.current) storyState.camera.lookAt.copy(controls.current.target);
  });
  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enableDamping
      target={[storyState.camera.lookAt.x, storyState.camera.lookAt.y, storyState.camera.lookAt.z]}
    />
  );
}
