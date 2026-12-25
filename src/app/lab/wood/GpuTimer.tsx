'use client';

import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';

/** Exponential smoothing of the GPU frame time readout. */
const SMOOTHING = 0.1;

export const gpuStats = { frameMs: Number.NaN, supported: false };

interface TimerExt {
  TIME_ELAPSED_EXT: number;
  GPU_DISJOINT_EXT: number;
}

/**
 * Takes over rendering (useFrame priority 1) to time each frame on the GPU with
 * EXT_disjoint_timer_query_webgl2. Shows n/a where the extension is unavailable.
 */
export function GpuTimer() {
  const gl = useThree((s) => s.gl);
  const ext = useRef<TimerExt | null>(null);
  const pending = useRef<WebGLQuery | null>(null);

  useEffect(() => {
    ext.current = gl
      .getContext()
      .getExtension('EXT_disjoint_timer_query_webgl2') as TimerExt | null;
    gpuStats.supported = ext.current !== null;
  }, [gl]);

  useFrame(({ gl: renderer, scene, camera }) => {
    const ctx = renderer.getContext() as WebGL2RenderingContext;
    const e = ext.current;
    if (e && !pending.current) {
      const q = ctx.createQuery();
      ctx.beginQuery(e.TIME_ELAPSED_EXT, q);
      renderer.render(scene, camera);
      ctx.endQuery(e.TIME_ELAPSED_EXT);
      pending.current = q;
    } else {
      renderer.render(scene, camera);
    }
    const q = pending.current;
    if (e && q && ctx.getQueryParameter(q, ctx.QUERY_RESULT_AVAILABLE)) {
      if (!ctx.getParameter(e.GPU_DISJOINT_EXT)) {
        const ms = (ctx.getQueryParameter(q, ctx.QUERY_RESULT) as number) / 1e6;
        gpuStats.frameMs = Number.isNaN(gpuStats.frameMs)
          ? ms
          : gpuStats.frameMs + (ms - gpuStats.frameMs) * SMOOTHING;
      }
      ctx.deleteQuery(q);
      pending.current = null;
    }
  }, 1);

  return null;
}
