'use client';

import { useFrame, useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import { debugStats } from './debugStats';
import { renderStats } from './post/worlds';

/** fps smoothing factor (exponential moving average). */
const FPS_SMOOTHING = 0.05;

/**
 * Reads renderer stats every frame (values are the previous frame's totals: StoryRenderer resets
 * gl.info itself, so every pass of a frame counts, shadow maps included).
 */
export default function DebugProbe() {
  const get = useThree((s) => s.get);
  useEffect(() => {
    // Read by Playwright (draw calls, triangles, frame count) and handy in the console.
    const w = window as unknown as {
      __debugStats?: typeof debugStats;
      __debugScene?: unknown;
      __render?: typeof renderStats;
    };
    w.__debugStats = debugStats;
    w.__render = renderStats;
    w.__debugScene = get().scene;
  }, [get]);
  useFrame(({ gl }, delta) => {
    debugStats.frames++;
    if (delta > 0) debugStats.fps += (1 / delta - debugStats.fps) * FPS_SMOOTHING;
    debugStats.calls = gl.info.render.calls;
    debugStats.triangles = gl.info.render.triangles;
    debugStats.geometries = gl.info.memory.geometries;
    debugStats.textures = gl.info.memory.textures;
  });
  return null;
}
