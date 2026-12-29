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

interface Gate {
  frames: number;
  frameSeconds: number;
  timeoutSeconds: number;
}
const DESKTOP_GATE: Gate = {
  frames: STREAMING.settleFrames,
  frameSeconds: STREAMING.settleFrameSeconds,
  timeoutSeconds: STREAMING.settleTimeoutSeconds,
};
/** Touch screens pass a gentler gate (STREAMING.settleTouch): a phone holds 30 fps at best. */
const TOUCH_GATE: Gate = STREAMING.settleTouch;

export function SettleGate() {
  const setSceneSettled = useAppStore((s) => s.setSceneSettled);
  const state = useRef({ done: false, calm: 0, elapsed: 0, gate: null as Gate | null });
  useFrame((_, delta) => {
    const s = state.current;
    if (s.done) return;
    s.gate ??= window.matchMedia('(pointer: coarse)').matches ? TOUCH_GATE : DESKTOP_GATE;
    const gate = s.gate;
    s.elapsed += delta;
    const registered = WORLD_IDS.some((id) => worlds[id].root !== null);
    const calm =
      registered && !renderStats.warming && !uploadsPending() && delta < gate.frameSeconds;
    s.calm = calm ? s.calm + 1 : 0;
    if (s.calm >= gate.frames || s.elapsed > gate.timeoutSeconds) {
      s.done = true;
      setSceneSettled(true);
    }
  });
  return null;
}
