'use client';

import { Suspense, useEffect, useState } from 'react';
import { useAppStore } from '@/store/useAppStore';
import { chapterIndexOf, isSceneAhead, isSceneNear } from './chapters';
import {
  LOOKAHEAD_DELAY_SECONDS,
  LOOKAHEAD_TIERS,
  SCENE_LOOKAHEAD_DISTANCE,
  SCENE_MOUNT_DISTANCE,
  SCENE_PRELOAD_DISTANCE,
  SCENES,
  type SceneId,
} from './sceneRegistry';

/**
 * Test-only: `?skipScenes=forest,grain` leaves those scenes out, so story-engine tests don't wait
 * on heavy scenes in a software renderer. Honoured only in automated browsers (navigator.webdriver).
 */
const SKIP_SCENES_PARAM = 'skipScenes';
function readSkippedScenes(): SceneId[] {
  if (!navigator.webdriver) return [];
  const raw = new URLSearchParams(window.location.search).get(SKIP_SCENES_PARAM);
  return raw ? (raw.split(',') as SceneId[]) : [];
}

/**
 * Mounts scenes near the camera (and, on medium and high, two chapters ahead) and unmounts far ones
 * (R3F disposes their geometries/materials).
 * Re-renders only when the chapter changes, never on scroll.
 */
export function SceneSwitch() {
  const chapter = useAppStore((s) => s.chapter);
  const current = chapter ? chapterIndexOf(chapter) : 0;
  const [skipped] = useState(readSkippedScenes);
  const tier = useAppStore((s) => s.tier);
  // Look ahead once the visitor has stayed in this chapter LOOKAHEAD_DELAY_SECONDS: never in a
  // chapter passed quickly (the dive), where a mount would land on screen. Behind the poster
  // (SettleGate) nothing is on screen yet, so there it looks ahead at once: the next scenes'
  // compiles and uploads happen before the story shows rather than just after. Only forward, so
  // moving on never unmounts what was mounted ahead.
  const hidden = !useAppStore((s) => s.sceneSettled);
  const [settledAt, setSettledAt] = useState(-1);
  useEffect(() => {
    const delay = hidden ? 0 : LOOKAHEAD_DELAY_SECONDS * 1000;
    const t = window.setTimeout(() => setSettledAt(current), delay);
    return () => window.clearTimeout(t);
  }, [current, hidden]);
  const lookahead = settledAt === current && LOOKAHEAD_TIERS.includes(tier);

  useEffect(() => {
    for (const scene of SCENES) {
      if (isSceneNear(scene.chapterIndices, current, SCENE_PRELOAD_DISTANCE)) void scene.load();
    }
  }, [current]);

  return (
    <>
      {SCENES.filter(
        (s) =>
          !skipped.includes(s.id) &&
          (isSceneNear(s.chapterIndices, current, SCENE_MOUNT_DISTANCE) ||
            (lookahead && isSceneAhead(s.chapterIndices, current, SCENE_LOOKAHEAD_DISTANCE))),
      ).map(({ id, Component }) => (
        <Suspense key={id} fallback={null}>
          <Component />
        </Suspense>
      ))}
    </>
  );
}
