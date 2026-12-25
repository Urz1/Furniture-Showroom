'use client';

/**
 * Puts the dive's real flat-board photo on the hero plank's top face, exactly where the forest
 * plate shows it (src/scenes/forest/plates/config.ts PLATES.photos.board), so the grain wipe into
 * the workshop goes from real wood to the same real wood. GrainDriver fades it out on the pull-back.
 */
import { useEffect } from 'react';
import type { Texture } from 'three';
import { PLATES } from '@/scenes/forest/plates/config';
import { placementRows } from '@/scenes/forest/plates/plateMaterial';
import { acquirePhoto, photoAspect, photoMean, photoTint } from '@/scenes/forest/plates/photos';
import { useAppStore } from '@/store/useAppStore';
import { setScanDecal } from '@/three/materials/woodGrain/scans';
import { grainWoodUniforms } from './grainWood';

function attach(texture: Texture | null): void {
  const u = grainWoodUniforms;
  if (texture) {
    placementRows(
      PLATES.photos.board,
      photoAspect('board'),
      u.uScanDecalMap0.value,
      u.uScanDecalMap1.value,
    );
    photoTint('board', u.uScanDecalTint.value);
  }
  const m = photoMean('board');
  setScanDecal(u, texture, 0.2126 * m[0]! + 0.7152 * m[1]! + 0.0722 * m[2]!);
}

export function BoardDecal() {
  const tier = useAppStore((s) => s.tier);
  useEffect(() => {
    const release = acquirePhoto('board', tier, attach);
    return () => {
      attach(null);
      release();
    };
  }, [tier]);
  return null;
}
