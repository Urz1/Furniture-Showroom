'use client';

/**
 * <Backplate id="wood-closeup" progress={() => p} />: a filmed sequence filling the view behind
 * everything, scrubbed by `progress` (0..1, read every frame, so React never re-renders on scroll).
 */
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { Mesh, SRGBColorSpace, Texture, Vector2, type WebGLRenderer } from 'three';
import { fullScreenTriangle } from '../post/passes';
import type { FrameSequence } from './FrameSequence';
import { coverFit, createBackplateMaterial } from './plateMaterial';
import { useFrameSequence } from './useFrameSequence';

export interface BackplateProps {
  id: string;
  /** Scrub position, 0..1 (called every frame). */
  progress: () => number;
  /** Aspect of the view the plate fills (default: the canvas). */
  viewAspect?: () => number;
  /** Called when a new frame goes on screen, with its index (tests, debug). */
  onShow?: (index: number) => void;
}

const size = new Vector2();

interface PlateResources {
  material: ReturnType<typeof createBackplateMaterial>;
  texture: Texture;
  mesh: Mesh;
  shown: ImageBitmap | null;
}

/** Per frame: scrub, upload the frame if it changed, cover-fit to the view. */
function showFrame(
  res: PlateResources,
  player: FrameSequence,
  gl: WebGLRenderer,
  progress: () => number,
  viewAspect?: () => number,
  onShow?: (index: number) => void,
): void {
  player.setProgress(progress());
  const frame = player.current();
  if (!frame) return;
  if (frame !== res.shown) {
    res.texture.image = frame;
    res.texture.needsUpdate = true;
    res.shown = frame;
    onShow?.(player.shownIndex);
  }
  gl.getDrawingBufferSize(size);
  const aspect = viewAspect ? viewAspect() : size.x / size.y;
  coverFit(player.width / player.height, aspect, res.material.uniforms.uCover.value);
  res.mesh.visible = true;
}

export function Backplate({ id, progress, viewAspect, onShow }: BackplateProps) {
  const [player] = useFrameSequence(id);
  const gl = useThree((s) => s.gl);
  const res = useMemo(() => {
    const material = createBackplateMaterial();
    const texture = new Texture();
    texture.colorSpace = SRGBColorSpace;
    texture.generateMipmaps = false;
    material.uniforms.tFrame.value = texture;
    const mesh = new Mesh(fullScreenTriangle(), material);
    mesh.frustumCulled = false;
    mesh.renderOrder = -1000;
    mesh.visible = false;
    const r: PlateResources = { material, texture, mesh, shown: null };
    return r;
  }, []);

  useEffect(
    () => () => {
      res.mesh.geometry.dispose();
      res.material.dispose();
      res.texture.dispose();
    },
    [res],
  );

  useFrame(() => {
    if (player) showFrame(res, player, gl, progress, viewAspect, onShow);
  });

  return <primitive object={res.mesh} />;
}
