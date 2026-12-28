'use client';

import { useEffect, useRef } from 'react';
import type { MappedBranch } from '@/content/branches';
import { REAL_MAP } from '@/scenes/city/realMap/config';
import { mapOpacity } from '@/scenes/city/realMap/flight';
import type { RealMapController } from '@/scenes/city/realMap/engine';
import { storyProgress } from '@/store/storyProgress';
import { useAppStore } from '@/store/useAppStore';
import { realMap } from '@/store/realMap';

/**
 * The real map of Addis Ababa at the end of the story, a full-screen layer over the 3D canvas
 * (under the story lines, markers and contact). The engine (MapLibre, a lazy chunk) loads from
 * REAL_MAP.timing.preloadFrom; a rAF loop reads storyProgress (React never re-renders on scroll),
 * fades the layer in under the ceiling white-out and steers the flight. If the map cannot start
 * (no WebGL, tiles unreachable) the 3D city underneath stays as it is.
 */
export function RealMap({
  branches,
  text,
}: {
  branches: MappedBranch[];
  text: { region: string; hint: string };
}) {
  const root = useRef<HTMLDivElement>(null);
  const canvasHost = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = root.current;
    const host = canvasHost.current;
    if (!el || !host || branches.length === 0) return;
    let controller: RealMapController | null = null;
    let loading = false;
    let disposed = false;
    let frame = 0;
    let lastProgress = -1;
    let lastOpacity = -1;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

    const load = () => {
      loading = true;
      import('@/scenes/city/realMap/engine')
        .then(({ createRealMap }) => {
          if (disposed) return;
          controller = createRealMap(host, {
            tier: useAppStore.getState().tier,
            branches,
            reducedMotion: reduced.matches,
            labels: { region: text.region },
          });
          lastProgress = -1;
        })
        .catch(() => {
          // No map: the 3D city stays (it is never hidden unless the map covers it).
          controller = null;
        });
    };

    const tick = () => {
      frame = requestAnimationFrame(tick);
      const p = storyProgress.value;
      if (!loading && p >= REAL_MAP.timing.preloadFrom) load();
      const opacity = controller && realMap.ready ? mapOpacity(p) : 0;
      const faded = opacity !== lastOpacity;
      if (faded) {
        lastOpacity = opacity;
        realMap.opacity = opacity;
        realMap.covering = opacity >= 1;
        el.style.opacity = String(opacity);
        el.toggleAttribute('data-visible', opacity > 0);
        el.inert = opacity < 0.5;
      }
      // Steer only while the map is (nearly) on screen and the scroll moved, or it just faded (the
      // marker positions pass from the 3D city to the map at half opacity).
      if (controller && (p !== lastProgress || faded) && (opacity > 0 || !realMap.ready)) {
        lastProgress = p;
        controller.update(p);
      }
    };
    frame = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      controller?.destroy();
      realMap.opacity = 0;
      realMap.covering = false;
    };
  }, [branches, text.region]);

  return (
    <div ref={root} className="real-map" inert>
      <div ref={canvasHost} className="real-map__canvas" />
      <p className="real-map__hint">{text.hint}</p>
    </div>
  );
}
