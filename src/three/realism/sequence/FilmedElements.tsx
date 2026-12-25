'use client';

/**
 * <FilmedElements id="dust-falling" layers={[...]} progress={() => p} />
 *
 * Real elements shot on black (dust, sawdust, mist; Realism.md) as additive textured planes in the
 * scene, facing the camera. Each layer plays its loop in time (dust keeps drifting when the visitor
 * stops) and is pushed along by scroll (scrollFrames per full progress), so it stays scroll-synced.
 * The clip is held whole on the GPU (ElementClip, shared by every layer): each layer shows two
 * points of the loop, half a loop apart, crossfaded, so the loop point never shows.
 */
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { Mesh, PlaneGeometry, Vector3, type Camera } from 'three';
import type { ElementClip } from './ElementClip';
import { createElementMaterial, showElementFrame } from './plateMaterial';
import { useElementClip } from './useElementClip';

export interface ElementLayer {
  position: [number, number, number];
  /** Plane width in metres (height follows the clip's aspect). */
  width: number;
  intensity?: number;
  tint?: [number, number, number];
  /** Start offset in the loop (0..1), so layers of one clip never line up. */
  phase?: number;
  /** Playback speed multiplier (smaller = slower drift, reads as farther away). */
  speed?: number;
}

export interface FilmedElementsProps {
  id: string;
  layers: readonly ElementLayer[];
  /** Scroll position 0..1 (called every frame). */
  progress: () => number;
  /** Frames advanced by a full 0 -> 1 scroll. */
  scrollFrames?: number;
}

interface LayerResources {
  mesh: Mesh;
  material: ReturnType<typeof createElementMaterial>;
}

/** Per frame and layer: pick the loop's two layers, crossfade, face the camera. No uploads. */
function updateLayer(
  r: LayerResources,
  layer: ElementLayer,
  clip: ElementClip,
  camera: Camera,
  time: number,
  progress: number,
  scrollFrames: number,
): void {
  const n = clip.frameCount;
  const t = time * clip.fps * (layer.speed ?? 1) + progress * scrollFrames + (layer.phase ?? 0) * n;
  if (!showElementFrame(r.material, clip, t)) return;
  r.mesh.scale.set(layer.width, (layer.width * clip.height) / clip.width, 1);
  r.mesh.quaternion.copy(camera.quaternion);
  r.mesh.visible = true;
}

export function FilmedElements({ id, layers, progress, scrollFrames = 0 }: FilmedElementsProps) {
  const clip = useElementClip(id);
  const res = useMemo(() => {
    const geometry = new PlaneGeometry(1, 1);
    return layers.map((layer) => {
      const material = createElementMaterial();
      material.uniforms.uIntensity.value = layer.intensity ?? 1;
      if (layer.tint) material.uniforms.uTint.value = new Vector3(...layer.tint);
      const mesh = new Mesh(geometry, material);
      mesh.position.set(...layer.position);
      mesh.visible = false;
      mesh.renderOrder = 10;
      const r: LayerResources = { mesh, material };
      return r;
    });
  }, [layers]);

  useEffect(
    () => () => {
      res[0]?.mesh.geometry.dispose();
      for (const r of res) r.material.dispose();
    },
    [res],
  );

  useFrame(({ camera, clock }) => {
    if (!clip) return;
    const p = progress();
    for (let i = 0; i < res.length; i++) {
      updateLayer(res[i]!, layers[i]!, clip, camera, clock.elapsedTime, p, scrollFrames);
    }
  });

  return (
    <>
      {res.map((r, i) => (
        <primitive key={i} object={r.mesh} />
      ))}
    </>
  );
}
