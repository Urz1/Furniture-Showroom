'use client';

import { useAppStore } from '@/store/useAppStore';

/**
 * Static first-paint poster (pure CSS, no image request). Fades out once the WebGL canvas exists and the
 * camera has been placed at the real scroll position (so a mid-page reload never shows a jump) and
 * the first scene has settled (SettleGate: its one-off loading stalls stay hidden).
 * Stage 1+ replaces the gradient with a rendered still of the first frame.
 */
export function Poster() {
  const ready = useAppStore((s) => s.canvasReady && s.storyReady && s.sceneSettled);
  return <div className="poster" aria-hidden="true" data-hidden={ready} />;
}
