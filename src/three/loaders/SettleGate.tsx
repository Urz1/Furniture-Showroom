'use client';

/**
 * Holds the canvas behind the static poster until the first scene has settled: its shaders
 * warmed, its textures on the GPU and a short run of smooth frames, or STREAMING.settleTimeout
 * at the latest. The first seconds after load are where the one-off compiles and uploads land
 * (0.1-0.3 s stalls, measured on an integrated GPU); behind the poster nobody sees them, and the
 * story opens on a frame that already moves smoothly.
 */
import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { useAppStore } from '@/store/useAppStore';
import { STREAMING } from '@/three/config';
import { WORLD_IDS, renderStats, worlds } from '@/three/post/worlds';
import { uploadsPending } from './uploadQueue';

export function SettleGate() {
  const setSceneSettled = useAppStore((s) => s.setSceneSettled);
  const state = useRef({ done: false, calm: 0, elapsed: 0 });
  useFrame((_, delta) => {
    const s = state.current;
    if (s.done) return;
    s.elapsed += delta;
    const registered = WORLD_IDS.some((id) => worlds[id].root !== null);
    const calm =
      registered &&
      !renderStats.warming &&
      !uploadsPending() &&
      delta < STREAMING.settleFrameSeconds;
    s.calm = calm ? s.calm + 1 : 0;
    if (s.calm >= STREAMING.settleFrames || s.elapsed > STREAMING.settleTimeoutSeconds) {
      s.done = true;
      setSceneSettled(true);
    }
  });
  return null;
}
