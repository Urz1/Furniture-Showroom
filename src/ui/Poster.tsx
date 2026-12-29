'use client';

import { useAppStore } from '@/store/useAppStore';
import { POSTERS } from './posterConfig';

const [landscape, portrait] = POSTERS.views;
const src = (name: string, ext: 'avif' | 'webp') => `/posters/${name}.${ext}`;

/**
 * The first paint: a still of the story's real first frame (scripts/capture-posters.ts), so the
 * forest is there the instant the page arrives instead of a blank gradient while the 3D loads.
 * Portrait screens get a portrait capture. It fades out once the WebGL canvas exists, the camera
 * has been placed at the real scroll position (a mid-page reload never shows a jump) and the
 * first scene has settled (SettleGate: its one-off loading stalls stay hidden); the canvas then
 * fades in over the same picture.
 */
export function Poster() {
  const ready = useAppStore((s) => s.canvasReady && s.storyReady && s.sceneSettled);
  return (
    <div className="poster" aria-hidden="true" data-hidden={ready}>
      <picture>
        <source
          media="(max-aspect-ratio: 1/1)"
          type="image/avif"
          srcSet={src(portrait.name, 'avif')}
        />
        <source
          media="(max-aspect-ratio: 1/1)"
          type="image/webp"
          srcSet={src(portrait.name, 'webp')}
        />
        <source type="image/avif" srcSet={src(landscape.name, 'avif')} />
        <img
          className="poster__still"
          src={src(landscape.name, 'webp')}
          alt=""
          width={landscape.outWidth}
          height={Math.round((landscape.outWidth * landscape.height) / landscape.width)}
          fetchPriority="high"
          decoding="async"
        />
      </picture>
    </div>
  );
}
