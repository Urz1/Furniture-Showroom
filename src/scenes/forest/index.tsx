'use client';

import { WorldRoot } from '@/three/post/WorldRoot';
import { ForestSound } from './ForestSound';
import { ForestPlate } from './plates/ForestPlate';

/**
 * Scene 1: the forest at dawn and the dive into the cut end (progress 0.00-0.25), from real images
 * (Realism.md): filmed forest walk, real cut-end and macro photos, filmed mist (src/scenes/forest/
 * plates). The plate lives in the forest world, so the hand-over renderer wipes it into the
 * workshop exactly as before. The earlier procedural forest (Trees, HeroTree, Mist, LightShafts,
 * DawnLight, Ground, SkyGlow) is no longer mounted; its files stay for reference until removed.
 */
export default function ForestScene() {
  return (
    <WorldRoot id="forest">
      <ForestPlate />
      <ForestSound />
    </WorldRoot>
  );
}
