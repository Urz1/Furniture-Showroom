'use client';

import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { ADAPTIVE_RESOLUTION as A } from '@/three/config';
import { debugStats } from '@/three/debugStats';
import { uploadsPending } from '@/three/loaders/uploadQueue';
import { renderStats } from '@/three/post/worlds';
import { useAppStore } from '@/store/useAppStore';
import { judgeWindow, lowerTier, saveCap } from './governor';
import { TIER_SETTINGS } from './tiers';

/** Touch-first devices hold 30 fps, everything else 60. */
function targetFrameMs(): number {
  const touch = window.matchMedia('(pointer: coarse)').matches;
  return 1000 / (touch ? A.targetFps.touch : A.targetFps.desktop);
}

/**
 * Keeps the frame rate on any device by adjusting render resolution: when a measuring window has
 * too many slow frames the canvas DPR steps down (to the tier's minResolution at most), and it
 * steps back up after a run of fast windows. Still slow at the lowest resolution, the tier itself
 * steps down (src/three/quality/governor.ts). One-off long frames (a tab switch, an asset
 * arriving) and hand-over frames are ignored, so only sustained GPU load changes the resolution.
 * Never re-renders React.
 */
export function AdaptiveResolution() {
  const tier = useAppStore((s) => s.tier);
  const tierSource = useAppStore((s) => s.tierSource);
  const setTier = useAppStore((s) => s.setTier);
  const setDpr = useThree((s) => s.setDpr);
  const settings = TIER_SETTINGS[tier];
  const st = useRef({
    scale: 1,
    elapsed: 0,
    frames: 0,
    slow: 0,
    calm: 0,
    since: 0,
    budget: 16.7,
    stuck: 0,
  });

  useEffect(() => {
    const s = st.current;
    s.scale = 1;
    s.elapsed = s.frames = s.slow = s.calm = s.since = s.stuck = 0;
    s.budget = targetFrameMs() * A.slowFactor;
    debugStats.resolution = 1;
  }, [tier]);

  useFrame((_, delta) => {
    const s = st.current;
    const ms = delta * 1000;
    s.since += delta;
    // Hand-overs (several passes) are short and already drawn at offscreenScale: a resize there
    // costs more than it saves (measured ~200 ms per step), so only plain frames are judged.
    // Nor while a scene arrives (warm-up, uploads): that load passes on its own.
    if (
      s.since < A.settleSeconds ||
      ms > A.ignoreFrameMs ||
      renderStats.passes > 1 ||
      renderStats.warming ||
      uploadsPending()
    )
      return;
    s.frames++;
    if (ms > s.budget) s.slow++;
    s.elapsed += delta;
    if (s.elapsed < A.windowSeconds) return;
    const share = s.slow / Math.max(1, s.frames);
    s.elapsed = s.frames = s.slow = 0;
    // Still slow at the lowest resolution: the governor steps the tier down once in a while.
    // Never a tier set by hand, and never under automated tests (their tier is pinned).
    const judged = judgeWindow(
      s.stuck,
      share > A.dropShare,
      s.scale <= settings.minResolution + 1e-3,
    );
    s.stuck = judged.stuck;
    if (judged.drop && tierSource !== 'override' && !navigator.webdriver) {
      const lower = lowerTier(tier);
      if (lower) {
        saveCap(lower);
        setTier(lower, 'governor');
        return;
      }
    }
    let next = s.scale;
    if (share > A.dropShare) {
      next = Math.max(settings.minResolution, s.scale - A.step);
      s.calm = 0;
    } else if (share < A.raiseShare) {
      if (++s.calm >= A.raiseAfterWindows) {
        next = Math.min(1, s.scale + A.step);
        s.calm = 0;
      }
    } else s.calm = 0;
    if (Math.abs(next - s.scale) < 1e-3) return;
    s.scale = next;
    debugStats.resolution = next;
    const device = Math.min(window.devicePixelRatio || 1, settings.dpr[1]);
    setDpr(Math.max(settings.dpr[0] * settings.minResolution, device * next));
  });

  return null;
}
