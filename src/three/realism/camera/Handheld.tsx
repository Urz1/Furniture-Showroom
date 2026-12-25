'use client';

/**
 * <Handheld camera={cam} track="/camera-tracks/walk.csv" />: layers a subtle hand-held drift on a
 * camera after its rig has placed it (useFrame priority between the rig, 0, and the renderer, 1).
 * Without `track` the drift is synthetic (handheld.ts). Off under prefers-reduced-motion.
 *
 * It never accumulates: if the rig did not move the camera this frame, last frame's offset is
 * taken off before the new one goes on.
 */
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useState } from 'react';
import { Euler, Quaternion, Vector3, type Camera } from 'three';
import { useAppStore } from '@/store/useAppStore';
import { HANDHELD } from '../config';
import { parseCameraTrack, sampleTrack, syntheticDrift, type CameraTrack } from './handheld';

/** After the rig (priority 0), before the renderer (priority 1). */
const HANDHELD_PRIORITY = 0.5;

export interface HandheldProps {
  /** Camera to move (default: the R3F camera). */
  camera?: Camera;
  /** URL of a camera-track CSV / JSON (see parseCameraTrack). */
  track?: string;
  /** Extra multiplier on the tier amount. */
  amount?: number;
  /** Time offset (s), so several cameras do not shake in step. */
  offset?: number;
}

export function Handheld({ camera, track, amount = 1, offset = 0 }: HandheldProps) {
  const defaultCamera = useThree((s) => s.camera);
  const cam = camera ?? defaultCamera;
  const tier = useAppStore((s) => s.tier);
  const [data, setData] = useState<CameraTrack | null>(null);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    if (!track) return;
    let alive = true;
    fetch(track)
      .then((r) => r.text())
      .then((text) => {
        if (alive) setData(parseCameraTrack(text));
      })
      .catch((error: unknown) => {
        if (process.env.NODE_ENV !== 'production')
          console.info('[handheld] track not loaded:', error);
      });
    return () => {
      alive = false;
      setData(null);
    };
  }, [track]);

  const work = useMemo(
    () => ({
      drift: new Float32Array(6),
      euler: new Euler(),
      q: new Quaternion(),
      offset: new Vector3(),
      basePos: new Vector3(),
      baseQuat: new Quaternion(),
      leftPos: new Vector3(Number.NaN, 0, 0),
      leftQuat: new Quaternion(),
    }),
    [],
  );

  useEffect(
    () => () => {
      // Hand the camera back without our offset.
      if (cam.position.equals(work.leftPos) && cam.quaternion.equals(work.leftQuat)) {
        cam.position.copy(work.basePos);
        cam.quaternion.copy(work.baseQuat);
      }
    },
    [cam, work],
  );

  useFrame(({ clock }) => {
    const k = reduced ? 0 : HANDHELD.amount[tier] * amount;
    // Rig did not touch the camera since last frame: start from where it put it.
    if (cam.position.equals(work.leftPos) && cam.quaternion.equals(work.leftQuat)) {
      cam.position.copy(work.basePos);
      cam.quaternion.copy(work.baseQuat);
    }
    work.basePos.copy(cam.position);
    work.baseQuat.copy(cam.quaternion);
    if (k > 0) {
      const t = clock.elapsedTime + offset;
      const d = data ? sampleTrack(data, t, k, work.drift) : syntheticDrift(t, k, work.drift);
      // Camera-local translation and rotation.
      work.offset.set(d[0]!, d[1]!, d[2]!).applyQuaternion(cam.quaternion);
      cam.position.add(work.offset);
      cam.quaternion.multiply(work.q.setFromEuler(work.euler.set(d[3]!, d[4]!, d[5]!, 'YXZ')));
    }
    cam.updateMatrixWorld();
    work.leftPos.copy(cam.position);
    work.leftQuat.copy(cam.quaternion);
  }, HANDHELD_PRIORITY);

  return null;
}
