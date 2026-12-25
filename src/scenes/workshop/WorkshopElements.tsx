'use client';

/**
 * Real filmed elements in the workshop (Realism.md: real elements, not CG particles):
 * - the sawdust spray at the blade: a real powder burst shot on black, timed to the cut. It plays
 *   only while the saw moves forward through the wood, its level and playback rate follow the cut
 *   speed, it dies away when scrolling stops, and scrolling back throws nothing.
 * - the cloud the cut leaves: the same burst's slow tail, filled by cutting, settling over seconds.
 * - floating dust around the bench and the table: real falling motes, looping (FilmedElements).
 */
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { Mesh, PlaneGeometry, Vector3, type Camera } from 'three';
import { storyState } from '@/story/storyState';
import { debugStats } from '@/three/debugStats';
import type { Tier } from '@/three/quality/tiers';
import { FilmedElements, type ElementLayer } from '@/three/realism/sequence/FilmedElements';
import type { ElementClip } from '@/three/realism/sequence/ElementClip';
import { createElementMaterial, showElementFrame } from '@/three/realism/sequence/plateMaterial';
import { useElementClip } from '@/three/realism/sequence/useElementClip';
import { WORKSHOP } from './config';
import { CUT_Z, PLANK_REST_TOP_Y } from './layout';
import { sawX } from './motion';

const e = WORKSHOP.elements;
const { plank, saw } = WORKSHOP;

/** One element clip on a camera-facing plane (the clip itself is shared, on the GPU). */
interface Plate {
  mesh: Mesh;
  material: ReturnType<typeof createElementMaterial>;
}

function createPlate(intensity: number, tint: readonly number[]): Plate {
  const material = createElementMaterial();
  material.uniforms.uIntensity.value = intensity;
  material.uniforms.uTint.value.set(tint[0]!, tint[1]!, tint[2]!);
  material.uniforms.uOpacity.value = 0;
  const mesh = new Mesh(new PlaneGeometry(1, 1), material);
  mesh.visible = false;
  mesh.renderOrder = 10;
  return { mesh, material };
}

function disposePlate(p: Plate): void {
  p.mesh.geometry.dispose();
  p.material.dispose();
}

/** Shows loop position `pos` (frames) of the clip, at `opacity`, `width` m wide, facing the camera. */
function showPlate(
  p: Plate,
  clip: ElementClip,
  pos: number,
  opacity: number,
  width: number,
  camera: Camera,
): void {
  if (opacity <= 0.001 || !showElementFrame(p.material, clip, pos)) {
    p.mesh.visible = false;
    return;
  }
  p.material.uniforms.uOpacity.value = opacity;
  p.mesh.scale.set(width, (width * clip.height) / clip.width, 1);
  p.mesh.quaternion.copy(camera.quaternion);
  p.mesh.visible = true;
}

interface CutState {
  /** Saw beat last frame; NaN until the first frame, so loading mid-cut sprays nothing. */
  lastBeat: number;
  /** Smoothed cut speed, 0..1 of full speed. */
  speed: number;
  /** Loop positions (frames) of the spray and the cloud. */
  sprayPos: number;
  cloudPos: number;
  /** How much dust hangs in the air (0..1). */
  cloud: number;
}

/** Scratch (no per-frame allocation). */
const right = new Vector3();
const emit = new Vector3();

/**
 * Cut speed this frame (0..1 of full), and the teeth position, or -1 when nothing is thrown: the
 * beat did not move forward, jumped, or the teeth are off the board.
 */
function cutSpeed(s: CutState, dt: number): number {
  const beat = storyState.beats.saw;
  const delta = beat - s.lastBeat;
  s.lastBeat = beat;
  if (!(delta > 0) || delta > e.jumpBeat || beat <= 0 || beat >= 1 || dt <= 0) return 0;
  const half = plank.size[0] / 2;
  const reach = saw.blade.radius * e.behind;
  const bx = sawX(beat);
  if (bx - reach > half || bx + reach < -half) return 0;
  debugStats.sawdustEmitted += Math.round(delta * e.rate);
  return Math.min(delta / dt / e.spray.fullSpeed, 1);
}

function Sawdust() {
  const spray = useElementClip(e.spray.id);
  const cloud = useElementClip(e.cloud.id);
  const plates = useMemo(
    () => ({
      spray: createPlate(e.spray.intensity, e.spray.tint),
      cloud: createPlate(e.cloud.intensity, e.cloud.tint),
    }),
    [],
  );
  useEffect(
    () => () => {
      disposePlate(plates.spray);
      disposePlate(plates.cloud);
    },
    [plates],
  );
  const state = useRef<CutState>({
    lastBeat: Number.NaN,
    speed: 0,
    sprayPos: 0,
    cloudPos: 0,
    cloud: 0,
  });

  useFrame(({ camera }, dt) => {
    const s = state.current;
    const target = cutSpeed(s, dt);
    const tau = target > s.speed ? e.spray.attack : e.spray.release;
    s.speed += (target - s.speed) * (1 - Math.exp(-dt / tau));
    s.cloud = Math.min(1, s.cloud * Math.exp(-dt / e.cloud.settle) + s.speed * e.cloud.fill * dt);
    debugStats.sprayLevel = s.speed;
    if (!spray || !cloud) return;
    const fps = spray.fps;
    const [slow, fast] = e.spray.rate;
    s.sprayPos += dt * fps * (slow + (fast - slow) * s.speed);
    s.cloudPos += dt * cloud.fps;

    // The teeth leave the wood just behind the blade; the throw streams back along the cut (+x),
    // so the clip's left edge (where its burst enters) sits at the teeth.
    const bx = Math.min(
      sawX(storyState.beats.saw) + saw.blade.radius * e.behind,
      plank.size[0] / 2,
    );
    right.set(1, 0, 0).applyQuaternion(camera.quaternion);
    emit.set(bx, PLANK_REST_TOP_Y + e.spray.lift, CUT_Z);
    plates.spray.mesh.position
      .copy(emit)
      .addScaledVector(right, e.spray.width * (0.5 - e.spray.anchor));
    showPlate(plates.spray, spray, s.sprayPos, s.speed, e.spray.width, camera);
    plates.cloud.mesh.position.set(0, PLANK_REST_TOP_Y + e.cloud.lift, CUT_Z);
    showPlate(plates.cloud, cloud, s.cloudPos, s.cloud, e.cloud.width, camera);
  });

  return (
    <>
      <primitive object={plates.spray.mesh} />
      <primitive object={plates.cloud.mesh} />
    </>
  );
}

/** Floating dust layers per tier: low keeps one. */
const DUST_LAYERS: Record<Tier, readonly ElementLayer[]> = (() => {
  const all: ElementLayer[] = e.dust.layers.map((l) => ({
    position: [...l.position],
    width: l.width,
    phase: l.phase,
    speed: l.speed,
    intensity: e.dust.intensity,
    tint: [...e.dust.tint],
  }));
  return { low: all.slice(0, 1), medium: all, high: all };
})();
const progress = () => storyState.progress;

export function WorkshopElements({ tier }: { tier: Tier }) {
  return (
    <>
      <Sawdust />
      <FilmedElements id={e.dust.id} layers={DUST_LAYERS[tier]} progress={progress} />
    </>
  );
}
