'use client';

import { button, monitor, useControls } from 'leva';
import { useEffect, useRef } from 'react';
import { useAppStore } from '@/store/useAppStore';
import { cameraPathStore, keyframesToTs, liveKeyframes } from '@/story/cameraPathStore';
import { storyState } from '@/story/storyState';
import type { CameraKeyframe, ChapterId } from '@/story/timeline';
import { debugStats } from './debugStats';
import { renderStats } from './post/worlds';
import { TIERS, type Tier } from './quality/tiers';

/** How often leva monitors refresh, ms. */
const MONITOR_INTERVAL = 120;
const mon = (fn: () => number) => monitor(fn, { graph: false, interval: MONITOR_INTERVAL });

const toXYZ = (v: readonly number[]) => ({ x: v[0]!, y: v[1]!, z: v[2]! });
const fromXYZ = (v: { x: number; y: number; z: number }): [number, number, number] => [
  v.x,
  v.y,
  v.z,
];

function chapterKeyframes(chapter: ChapterId): { index: number; kf: CameraKeyframe }[] {
  return liveKeyframes.flatMap((kf, index) => (kf.chapter === chapter ? [{ index, kf }] : []));
}

/** Hidden debug panel at ?debug. */
export default function DebugPanel() {
  const tier = useAppStore((s) => s.tier);
  const tierSource = useAppStore((s) => s.tierSource);
  const setTier = useAppStore((s) => s.setTier);
  const setFreeCamera = useAppStore((s) => s.setFreeCamera);
  const chapter = useAppStore((s) => s.chapter) ?? 'forest';

  useControls('Story', {
    progress: mon(() => storyState.progress),
    chapterIndex: mon(() => storyState.chapterIndex),
    chapterProgress: mon(() => storyState.chapterProgress),
  });
  useControls('Renderer', {
    fps: mon(() => debugStats.fps),
    drawCalls: mon(() => debugStats.calls),
    triangles: mon(() => debugStats.triangles),
    geometries: mon(() => debugStats.geometries),
    // Scene renders per frame: 1 direct, 2 with depth of field, 3 in the grain hand-over.
    passes: mon(() => renderStats.passes),
    handoverMask: mon(() => renderStats.mask),
    depthOfField: mon(() => renderStats.dof),
  });
  useControls('Particles', {
    dust: mon(() => debugStats.dustCount),
    sawdustPool: mon(() => debugStats.sawdustPool),
    sawdustEmitted: mon(() => debugStats.sawdustEmitted),
  });

  const [, setQuality] = useControls('Quality', () => ({
    tier: {
      value: tier,
      options: [...TIERS],
      onChange: (value: Tier, _path, context) => {
        if (!context.initial) setTier(value, 'override');
      },
    },
    source: { value: tierSource, editable: false },
  }));
  useEffect(() => setQuality({ tier, source: tierSource }), [setQuality, tier, tierSource]);

  // Keyframe editor for the current chapter. `selected` is the index into liveKeyframes.
  const selected = useRef(chapterKeyframes(chapter)[0]?.index ?? 0);
  const edit = (patch: (kf: CameraKeyframe) => void) => {
    const kf = liveKeyframes[selected.current];
    if (!kf) return;
    patch(kf);
    cameraPathStore.rebuild();
  };

  const kfs = chapterKeyframes(chapter);
  const options = Object.fromEntries(kfs.map(({ index, kf }) => [`#${index} at ${kf.at}`, index]));

  useControls('Camera', {
    freeCamera: { value: false, onChange: (on: boolean) => setFreeCamera(on) },
  });

  type KfValues = {
    position: { x: number; y: number; z: number };
    lookAt: { x: number; y: number; z: number };
    fov: number;
    roll: number;
  };
  // leva's setter is only known after the hook runs; callbacks reach it through this ref.
  const setKfRef = useRef<(v: Partial<KfValues>) => void>(() => undefined);

  const [, setKf] = useControls(
    `Keyframes (${chapter})`,
    () => ({
      keyframe: {
        value: kfs[0]?.index ?? 0,
        options,
        onChange: (index: number) => {
          selected.current = index;
          const kf = liveKeyframes[index];
          if (kf) {
            setKfRef.current({
              position: toXYZ(kf.position),
              lookAt: toXYZ(kf.lookAt),
              fov: kf.fov,
              roll: kf.roll,
            });
          }
        },
      },
      position: {
        value: toXYZ(kfs[0]?.kf.position ?? [0, 0, 0]),
        step: 0.05,
        onChange: (v: { x: number; y: number; z: number }, _p, ctx) => {
          if (!ctx.initial) edit((kf) => (kf.position = fromXYZ(v)));
        },
      },
      lookAt: {
        value: toXYZ(kfs[0]?.kf.lookAt ?? [0, 0, 0]),
        step: 0.05,
        onChange: (v: { x: number; y: number; z: number }, _p, ctx) => {
          if (!ctx.initial) edit((kf) => (kf.lookAt = fromXYZ(v)));
        },
      },
      fov: {
        value: kfs[0]?.kf.fov ?? 45,
        min: 10,
        max: 90,
        step: 0.5,
        onChange: (v: number, _p, ctx) => {
          if (!ctx.initial) edit((kf) => (kf.fov = v));
        },
      },
      roll: {
        value: kfs[0]?.kf.roll ?? 0,
        min: -Math.PI / 2,
        max: Math.PI / 2,
        step: 0.01,
        onChange: (v: number, _p, ctx) => {
          if (!ctx.initial) edit((kf) => (kf.roll = v));
        },
      },
      'Capture from camera': button(() => {
        const { position, lookAt } = storyState.camera;
        setKfRef.current({ position: toXYZ(position.toArray()), lookAt: toXYZ(lookAt.toArray()) });
      }),
      'Copy as TypeScript': button(() => {
        const ts = keyframesToTs(chapterKeyframes(chapter).map((k) => k.kf));
        console.info(`[debug] ${chapter} keyframes:\n${ts}`);
        void navigator.clipboard?.writeText(ts).catch(() => undefined);
      }),
    }),
    [chapter],
  );
  useEffect(() => {
    setKfRef.current = setKf as (v: Partial<KfValues>) => void;
  }, [setKf]);

  return null;
}
