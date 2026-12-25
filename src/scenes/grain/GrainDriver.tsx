'use client';

import { useFrame } from '@react-three/fiber';
import { useEffect } from 'react';
import type { PerspectiveCamera } from 'three';
import { rangeProgress } from '@/story/chapters';
import { storyState } from '@/story/storyState';
import { PLATE_TIMING } from '@/story/timeline';
import { GRAIN } from './config';
import { grainFocus, grainWoodUniforms } from './grainWood';

const smooth = (t: number) => t * t * (3 - 2 * t);

/** macroDetail for a camera distance (m) to the wood: 1 up close, 0 from GRAIN.macroDetail.far. */
export function macroDetailAt(distance: number): number {
  const { near, far } = GRAIN.macroDetail;
  return 1 - smooth(Math.min(Math.max((distance - near) / (far - near), 0), 1));
}

/** Near plane for the camera's height above the wood (GRAIN.near). */
export function macroNearAt(height: number): number {
  const { share, min, max } = GRAIN.near;
  return Math.min(Math.max(height * share, min), max);
}

function setMacroNear(camera: PerspectiveCamera): void {
  const near = macroNearAt(Math.abs(camera.position.y - grainFocus.y));
  if (Math.abs(camera.near - near) > 1e-5) {
    camera.near = near;
    camera.updateProjectionMatrix();
  }
}

/** How many GrainDrivers are mounted (the grain scene loads only around its chapter). */
let driving = 0;
export const grainDriverActive = () => driving > 0;

/** The slice (rings to plank), its drift off the pith and the board photo, from the story state.
 *  Also written by the hero table (HeroGrain) whenever the grain scene is not mounted, so a jump
 *  straight to the workshop or the showroom (Skip the story, a deep link) shows plank grain. */
export function writeGrainSlice(): void {
  const g = storyState.scenes.grain;
  const u = grainWoodUniforms;
  u.uSliceRotation.value = smooth(g.slice);
  u.uSliceOffset.value = smooth(g.drift) * GRAIN.slice.driftTo;
  // The real board photo on the plank (BoardDecal) gives way to the plank's scan, ring by ring.
  u.uScanDecalMix.value = 1 - smooth(rangeProgress(storyState.progress, PLATE_TIMING.decalOut));
}

/**
 * Writes the shared grain uniforms every frame from the story state: the slice turning from rings
 * to plank, the slice plane drifting off the pith, and detail rising as the camera nears the wood.
 * Runs before the render (default priority), so both worlds draw the same values.
 */
export function GrainDriver() {
  useEffect(() => {
    driving += 1;
    return () => {
      driving -= 1;
    };
  }, []);
  useFrame(({ camera }) => {
    setMacroNear(camera as PerspectiveCamera);
    writeGrainSlice();
    grainWoodUniforms.uMacroDetail.value = macroDetailAt(camera.position.distanceTo(grainFocus));
  });
  return null;
}
