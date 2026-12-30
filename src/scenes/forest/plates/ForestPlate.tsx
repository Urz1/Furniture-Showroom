'use client';

/**
 * The real forest and dive (config.ts): one full-screen plate in the forest world, driven every
 * frame from the story state (React never re-renders on scroll). Disposes its geometry, material,
 * frame textures and photos on unmount.
 */
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useState } from 'react';
import {
  Mesh,
  NoColorSpace,
  SRGBColorSpace,
  Texture,
  Vector3,
  type PerspectiveCamera,
} from 'three';
import { rangeProgress } from '@/story/chapters';
import { storyState } from '@/story/storyState';
import { GRAIN_SURFACE, PLATE_TIMING } from '@/story/timeline';
import { useAppStore } from '@/store/useAppStore';
import { fullScreenTriangle } from '@/three/realism/post/passes';
import type { FrameSequence } from '@/three/realism/sequence/FrameSequence';
import { coverFit } from '@/three/realism/sequence/plateMaterial';
import type { ElementClip } from '@/three/realism/sequence/ElementClip';
import { useElementClip } from '@/three/realism/sequence/useElementClip';
import { useFrameSequence } from '@/three/realism/sequence/useFrameSequence';
import type { Tier } from '@/three/quality/tiers';
import { PLATES } from './config';
import {
  MAX_MIST,
  createForestPlateMaterial,
  placementRows,
  type ForestPlateMaterial,
} from './plateMaterial';
import { CUT_PITCH, walkShare } from './walk';
import { acquirePhoto, photoAspect, photoTint, type PhotoName } from './photos';

const smooth = (t: number) => t * t * (3 - 2 * t);

/**
 * What the plate is showing, for tests and the debug panel (window.__forestPlate under ?debug or
 * automation): the walk frame wanted and shown, and how many photos and mist layers are ready.
 */
export const forestPlateStats = {
  walkTarget: -1,
  walkShown: -1,
  photos: 0,
  mistReady: 0,
  still: false,
};

const scratch = { forward: new Vector3() };

interface Frames {
  texture: Texture;
  shown: ImageBitmap | null;
}

function frames(grey: boolean): Frames {
  const texture = new Texture();
  texture.colorSpace = grey ? NoColorSpace : SRGBColorSpace;
  texture.generateMipmaps = false;
  return { texture, shown: null };
}

/** Upload the player's current frame if it changed. */
function upload(f: Frames, player: FrameSequence | undefined): boolean {
  const bitmap = player?.current() ?? null;
  if (!bitmap) return false;
  if (bitmap !== f.shown) {
    f.texture.image = bitmap;
    f.texture.needsUpdate = true;
    f.shown = bitmap;
  }
  return true;
}

interface Plate {
  material: ForestPlateMaterial;
  mesh: Mesh;
  walk: Frames;
  walkB: Frames;
  stillReady: boolean;
}

function createPlate(tier: Tier): Plate {
  const material = createForestPlateMaterial(tier, GRAIN_SURFACE);
  const mesh = new Mesh(fullScreenTriangle(), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1000;
  const plate: Plate = {
    material,
    mesh,
    walk: frames(false),
    walkB: frames(false),
    stillReady: false,
  };
  const u = material.uniforms;
  u.tWalk.value = plate.walk.texture;
  u.tWalkB.value = plate.walkB.texture;
  const ph = PLATES.photos;
  placementRows(ph.end, photoAspect('end'), u.uEndMap0.value, u.uEndMap1.value);
  placementRows(ph.macro, photoAspect('macro'), u.uMacroMap0.value, u.uMacroMap1.value);
  placementRows(ph.board, photoAspect('board'), u.uBoardMap0.value, u.uBoardMap1.value);
  u.uEndTexels.value.set(ph.widths.end[tier], ph.widths.end[tier] / photoAspect('end'));
  photoTint('end', u.uEndTint.value);
  photoTint('macro', u.uMacroTint.value);
  photoTint('board', u.uBoardTint.value);
  return plate;
}

/** The walk: by distance walked, or crossfading stills under prefers-reduced-motion. */
function updateWalk(plate: Plate, walk: FrameSequence[], share: number, reduced: boolean): void {
  const u = plate.material.uniforms;
  const [a, b] = walk;
  if (!a) return;
  if (reduced && b) {
    const n = PLATES.walk.reducedStills - 1;
    const k = Math.min(Math.floor(share * n), n - 1);
    a.setFrame(Math.round((k / n) * (a.frameCount - 1)));
    b.setFrame(Math.round(((k + 1) / n) * (a.frameCount - 1)));
    u.uWalkMix.value = upload(plate.walkB, b) ? smooth(share * n - k) : 0;
  } else {
    a.setProgress(share);
    u.uWalkMix.value = 0;
  }
  upload(plate.walk, a);
  forestPlateStats.walkTarget = reduced ? -1 : Math.round(share * (a.frameCount - 1));
  forestPlateStats.walkShown = a.shownIndex;
  coverFit(a.width / a.height, u.uAspect.value, u.uWalkCover.value);
}

/** Each mist layer: two points of its clip (on the GPU) half a loop apart, crossfading, so the
 *  loop never shows. No uploads: only the layer indices change. */
function updateMist(
  plate: Plate,
  mist: readonly (ElementClip | null)[],
  p: number,
  share: number,
  tier: Tier,
) {
  const u = plate.material.uniforms;
  const fade = 1 - smooth(rangeProgress(p, PLATE_TIMING.mistOut));
  const count = PLATES.mist.count[tier];
  forestPlateStats.mistReady = 0;
  for (let i = 0; i < MAX_MIST; i++) {
    const layer = PLATES.mist.layers[i];
    const clip = mist[i] ?? null;
    const m = u.uMist.value[i]!;
    if (!layer || i >= count || !clip) {
      m.x = 0;
      continue;
    }
    const n = clip.frameCount;
    const pos = (p * layer.loops * n) % n;
    const la = clip.nearest(pos);
    const lb = clip.nearest((pos + n / 2) % n);
    const ready = la >= 0 && lb >= 0;
    // Bound only once the clip is on the GPU: binding it earlier made three upload it whole, at
    // once, on the next frame, ahead of the upload queue's layer-by-layer streaming.
    u.tMist.value[i] = ready ? clip.texture : null;
    u.uMistLayers.value[i]!.set(Math.max(la, 0), Math.max(lb, 0));
    if (ready) forestPlateStats.mistReady += 1;
    u.uMistMix.value[i] = (1 - Math.cos((2 * Math.PI * pos) / n)) / 2;
    u.uMistAspect.value[i]!.set(clip.width / clip.height, 1);
    m.set(
      ready ? layer.intensity * fade : 0,
      layer.scale * (1 + layer.grow * share),
      layer.offset[0] + layer.drift[0] * share,
      layer.offset[1] + layer.drift[1] * share,
    );
  }
  const beams = PLATES.beams;
  u.uBeamAmount.value =
    beams.enabled[tier] && u.uMist.value[0]!.x > 0
      ? beams.intensity * fade * (1 - u.uCut.value)
      : 0;
  for (let i = 0; i < beams.list.length; i++) {
    const b = beams.list[i]!;
    u.uBeams.value[i]!.x = b.x + Math.sign(b.x - 0.5) * beams.spread * share;
  }
}

function updateCamera(plate: Plate, camera: PerspectiveCamera, aspect: number): void {
  const u = plate.material.uniforms;
  u.uAspect.value = aspect;
  u.uInvProj.value.copy(camera.projectionMatrixInverse);
  u.uCamWorld.value.copy(camera.matrixWorld);
  u.uViewProj.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  u.uCamPos.value.copy(camera.position);
}

function updatePlate(
  plate: Plate,
  walk: FrameSequence[],
  mist: readonly (ElementClip | null)[],
  camera: PerspectiveCamera,
  aspect: number,
  tier: Tier,
  reduced: boolean,
): void {
  const p = storyState.progress;
  const u = plate.material.uniforms;
  const share = walkShare(p);
  updateCamera(plate, camera, aspect);
  updateWalk(plate, walk, share, reduced);
  u.uStill.value = plate.stillReady && share >= PLATES.walk.stillFrom ? 1 : 0;
  forestPlateStats.still = u.uStill.value > 0;
  const push = smooth(rangeProgress(p, PLATE_TIMING.push));
  const zoom = 1 + (PLATES.walk.pushZoom - 1) * push;
  u.uZoom.value = zoom;
  u.uCut.value = smooth(rangeProgress(p, PLATE_TIMING.cut));
  // During the push the trunk follows the camera as it tilts down to the cut end (the walk itself
  // is the footage's own camera). Clamped to the zoom's slack so the frame never leaves the plate.
  camera.getWorldDirection(scratch.forward);
  const fovV = (camera.fov * Math.PI) / 180;
  const want = (((CUT_PITCH - Math.asin(scratch.forward.y)) / fovV) * push) / zoom;
  const slack = 1 - 1 / zoom;
  const ty = PLATES.walk.pushTarget[1];
  u.uPan.value.set(0, Math.min(Math.max(want, -ty * slack), (1 - ty) * slack));
  updateMist(plate, mist, p, share, tier);
  const g = storyState.scenes.grain;
  u.uFlat.value = smooth(g.slice);
  const w = smooth(g.warmth);
  const l = PLATES.light;
  const e = 2 ** (l.dawnExposure + (l.warmExposure - l.dawnExposure) * w);
  u.uLight.value.set(
    (l.dawn[0] + (l.warm[0] - l.dawn[0]) * w) * e,
    (l.dawn[1] + (l.warm[1] - l.dawn[1]) * w) * e,
    (l.dawn[2] + (l.warm[2] - l.dawn[2]) * w) * e,
  );
}

type PhotoSlot = 'tEnd' | 'tMacro' | 'tBoard' | 'tStill';

function setPhoto(plate: Plate, slot: PhotoSlot, texture: Texture): void {
  plate.material.uniforms[slot].value = texture;
  forestPlateStats.photos += 1;
  if (slot === 'tStill') plate.stillReady = true;
}

function disposePlate(plate: Plate): void {
  plate.mesh.geometry.dispose();
  plate.material.dispose();
  for (const f of [plate.walk, plate.walkB]) f.texture.dispose();
}

function exposeStats(): void {
  if (navigator.webdriver || new URLSearchParams(window.location.search).has('debug'))
    (window as unknown as { __forestPlate?: typeof forestPlateStats }).__forestPlate =
      forestPlateStats;
}

const PHOTO_SLOTS: [PhotoName, PhotoSlot][] = [
  ['end', 'tEnd'],
  ['macro', 'tMacro'],
  ['board', 'tBoard'],
  ['walkEnd', 'tStill'],
];

export function ForestPlate() {
  const tier = useAppStore((s) => s.tier);
  const size = useThree((s) => s.size);
  const [reduced] = useState(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  const walk = useFrameSequence(PLATES.walk.sequence, reduced ? 2 : 1);
  const mistSoft = useElementClip(PLATES.mist.layers[0].sequence);
  const mistWisps = useElementClip(
    PLATES.mist.count[tier] > 1 ? PLATES.mist.layers[1].sequence : null,
  );
  const plate = useMemo(() => createPlate(tier), [tier]);
  // Photos load once the walk is under way (PLATES.loadPhotosAt), or at once if the story starts
  // past that point (a deep link, a reload mid-story).
  const [photosWanted, setPhotosWanted] = useState(false);

  useEffect(() => () => disposePlate(plate), [plate]);

  useEffect(() => {
    if (!photosWanted) return;
    const releases = PHOTO_SLOTS.map(([name, slot]) =>
      acquirePhoto(name, tier, (t) => setPhoto(plate, slot, t)),
    );
    return () => {
      for (const r of releases) r();
      forestPlateStats.photos = 0;
    };
  }, [plate, tier, photosWanted]);

  useEffect(exposeStats, []);

  useFrame(({ camera }) => {
    if (!photosWanted && storyState.progress >= PLATES.loadPhotosAt) setPhotosWanted(true);
    updatePlate(
      plate,
      walk,
      [mistSoft, mistWisps],
      camera as PerspectiveCamera,
      size.width / Math.max(size.height, 1),
      tier,
      reduced,
    );
  });

  return <primitive object={plate.mesh} />;
}
