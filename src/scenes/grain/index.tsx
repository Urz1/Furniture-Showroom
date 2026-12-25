'use client';

import { BoardDecal } from './BoardDecal';
import { GrainDriver } from './GrainDriver';

/**
 * Scene 2, the dive into the rings (Stage 4). It owns no world of its own: the rings are the hero
 * tree's cut end (forest) and the plank's top face (workshop), both drawing the shared grain
 * uniforms this scene animates. The hand-over between them is src/three/post/StoryRenderer.
 * Its MacroLight is mounted by Experience for the whole story, not here: a light that comes and
 * goes with a scene changes the light count, and every lit material then recompiles in one frame
 * (a 0.1-0.2 s stall at the table reveal, measured).
 */
export default function GrainScene() {
  return (
    <>
      <GrainDriver />
      <BoardDecal />
    </>
  );
}
