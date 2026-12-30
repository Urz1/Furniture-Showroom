'use client';

import { useFrame, useThree } from '@react-three/fiber';
import { easing } from 'maath';
import { useEffect } from 'react';
import { MathUtils, Spherical, Vector3, type PerspectiveCamera } from 'three';
import { useAppStore } from '@/store/useAppStore';
import { createPose, sampleCameraPath } from './cameraPath';
import { cameraPathStore } from './cameraPathStore';
import { markOrbitHintSeen } from './orbitHint';
import { rangeProgress, trapezoidWeight } from './chapters';
import { storyState } from './storyState';
import { portraitFit } from './portraitFit';
import { CAMERA_OVERRIDES, PORTRAIT_FIT, RIG } from './timeline';

/** Polar angle limits for the orbit override so the camera never flips over the top. */
const MIN_POLAR = 0.15;
const MAX_POLAR = Math.PI - 0.15;
/** Orbit drag only starts when the orbit override is at least this blended in. */
const ORBIT_ACTIVE_WEIGHT = 0.05;

/**
 * Scratch state for the single camera rig, allocated once at module load so useFrame allocates
 * nothing and React never treats it as render state.
 */
const work = {
  base: createPose(),
  track: createPose(),
  look: new Vector3(),
  offset: new Vector3(),
  spherical: new Spherical(),
  lens: { fov: 45, roll: 0 },
  /** Portrait fit result (PORTRAIT_FIT). */
  fit: { fov: 45, distance: 1 },
  orbit: { yaw: 0, pitch: 0, targetYaw: 0, targetPitch: 0, dragging: false, x: 0, y: 0 },
  smoothScale: 1,
  /** 0 under prefers-reduced-motion, else 1. */
  swayScale: 1,
  /** Damped camera position before sway (what the path and "settled" refer to). */
  pos: new Vector3(),
  /** Look-at point with sway applied, used only for camera.lookAt. */
  swayLook: new Vector3(),
  /** False until pos has been seeded from the real camera (also after free-camera mode). */
  seeded: false,
  /** Story progress last frame: scrolling again sends an orbit back to the rail. */
  lastProgress: -1,
};

/**
 * Camera on a spline. Each frame: sample position/lookAt/fov/roll at story progress, blend in
 * overrides (orbit drag, sideways track), then damp toward the target so motion feels weighted.
 * Allocates nothing per frame.
 */
export function CameraRig() {
  const canvas = useThree((s) => s.gl.domElement);
  const freeCamera = useAppStore((s) => s.freeCamera);

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const touch = window.matchMedia('(pointer: coarse)').matches;
    work.smoothScale = reduced ? RIG.reducedMotionSmoothScale : touch ? RIG.touchSmoothScale : 1;
    work.swayScale = reduced ? 0 : 1;
    const el = canvas;
    const orbitDef = CAMERA_OVERRIDES.find((o) => o.kind === 'orbit');
    const o = work.orbit;
    const down = (e: PointerEvent) => {
      if (!orbitDef || (storyState.overrides[orbitDef.id] ?? 0) < ORBIT_ACTIVE_WEIGHT) return;
      o.dragging = true;
      o.x = e.clientX;
      o.y = e.clientY;
      markOrbitHintSeen();
    };
    const move = (e: PointerEvent) => {
      if (!o.dragging || !orbitDef || orbitDef.kind !== 'orbit') return;
      o.targetYaw = MathUtils.clamp(
        o.targetYaw - (e.clientX - o.x) * orbitDef.dragSpeed,
        -orbitDef.maxYaw,
        orbitDef.maxYaw,
      );
      o.targetPitch = MathUtils.clamp(
        o.targetPitch + (e.clientY - o.y) * orbitDef.dragSpeed,
        -orbitDef.maxPitch,
        orbitDef.maxPitch,
      );
      o.x = e.clientX;
      o.y = e.clientY;
    };
    const up = () => {
      o.dragging = false;
    };
    el.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return () => {
      el.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
  }, [canvas]);

  useFrame((state, rawDelta) => {
    if (freeCamera) work.seeded = false;
    if (!storyState.ready || freeCamera) return;
    const camera = state.camera as PerspectiveCamera;
    if (!work.seeded) {
      work.pos.copy(camera.position);
      work.seeded = true;
    }
    const dt = Math.min(rawDelta, RIG.maxDelta);
    const p = storyState.progress;
    const { base, track, look, offset, spherical, lens, orbit, pos, swayLook, fit } = work;

    sampleCameraPath(cameraPathStore.path, p, base);

    // Overrides blend in and out by their trapezoid weight (computed by the scroll engine).
    let orbitWeight = 0;
    for (const o of CAMERA_OVERRIDES) {
      const w = storyState.overrides[o.id] ?? 0;
      if (o.kind === 'track') {
        if (w <= 0) continue;
        const curves = cameraPathStore.tracks[o.id];
        if (!curves) continue;
        const t = rangeProgress(p, o);
        curves.position.getPoint(t, track.position);
        curves.lookAt.getPoint(t, track.lookAt);
        base.position.lerp(track.position, w);
        base.lookAt.lerp(track.lookAt, w);
      } else {
        orbitWeight = w;
      }
    }

    // Orbit: the drag offset damps back to the rail as the override fades, or as soon as the
    // visitor scrolls again (the orbit never fights the scroll).
    const scrolled = Math.abs(p - work.lastProgress) > RIG.orbitReturnOnScroll;
    work.lastProgress = p;
    if (scrolled && !orbit.dragging) {
      orbit.targetYaw = 0;
      orbit.targetPitch = 0;
    }
    if (orbitWeight < ORBIT_ACTIVE_WEIGHT) {
      orbit.targetYaw = 0;
      orbit.targetPitch = 0;
      orbit.dragging = false;
    }
    const orbitSmooth = RIG.orbitSmoothTime * work.smoothScale;
    easing.damp(orbit, 'yaw', orbit.targetYaw, orbitSmooth, dt);
    easing.damp(orbit, 'pitch', orbit.targetPitch, orbitSmooth, dt);
    if (orbitWeight > 0 && (orbit.yaw !== 0 || orbit.pitch !== 0)) {
      offset.subVectors(base.position, base.lookAt);
      spherical.setFromVector3(offset);
      spherical.theta += orbit.yaw * orbitWeight;
      spherical.phi = MathUtils.clamp(
        spherical.phi + orbit.pitch * orbitWeight,
        MIN_POLAR,
        MAX_POLAR,
      );
      offset.setFromSpherical(spherical);
      base.position.addVectors(base.lookAt, offset);
    }

    // Inspect mode: blend toward the framed three-quarter view of the lifted piece.
    const ins = storyState.inspect;
    if (ins.weight > 0) {
      base.position.lerp(ins.position, ins.weight);
      base.lookAt.lerp(ins.lookAt, ins.weight);
      base.fov += (ins.fov - base.fov) * ins.weight;
      base.roll *= 1 - ins.weight;
    }

    // Tall screens: widen the shot where it must show everything (the city overview, the
    // exploded diagram).
    const d = PORTRAIT_FIT.diagram;
    const cityWeight = rangeProgress(storyState.progress, PORTRAIT_FIT.range);
    const diagramWeight = trapezoidWeight(storyState.progress, d.start, d.end, d.blend);
    const fitWeight = cityWeight > 0 ? cityWeight : diagramWeight;
    storyState.camera.fitDistance = 1;
    if (fitWeight > 0) {
      const aspect = (camera as PerspectiveCamera).aspect;
      const city = cityWeight > 0;
      const design = city ? cameraPathStore.fitAspect : d.designAspect;
      const maxFov = city ? PORTRAIT_FIT.maxFov : d.maxFov;
      portraitFit(base.fov, aspect, design, maxFov, fitWeight, fit);
      base.fov = fit.fov;
      storyState.camera.fitDistance = fit.distance;
      if (fit.distance !== 1) {
        offset.subVectors(base.position, base.lookAt).multiplyScalar(fit.distance);
        base.position.addVectors(base.lookAt, offset);
      }
    }

    const target = storyState.camera.target;
    target.position.copy(base.position);
    target.lookAt.copy(base.lookAt);
    target.fov = base.fov;
    target.roll = base.roll;

    if (storyState.snapCamera) {
      pos.copy(base.position);
      look.copy(base.lookAt);
      lens.fov = base.fov;
      lens.roll = base.roll;
      storyState.snapCamera = false;
    } else {
      const s = work.smoothScale;
      easing.damp3(pos, base.position, RIG.positionSmoothTime * s, dt);
      easing.damp3(look, base.lookAt, RIG.lookAtSmoothTime * s, dt);
      easing.damp(lens, 'fov', base.fov, RIG.fovSmoothTime * s, dt);
      easing.damp(lens, 'roll', base.roll, RIG.rollSmoothTime * s, dt);
    }

    // Breathing sway on top of the damped pose, fading out as the walk stops at the hero tree.
    camera.position.copy(pos);
    swayLook.copy(look);
    const sway = (1 - storyState.beats.forestSlow) * work.swayScale;
    if (sway > 0) {
      const phase = 2 * Math.PI * RIG.sway.frequency * state.clock.elapsedTime;
      camera.position.x += RIG.sway.amplitude[0] * Math.sin(phase * 0.5) * sway;
      camera.position.y += RIG.sway.amplitude[1] * Math.sin(phase) * sway;
      swayLook.x += RIG.sway.lookAmplitude * Math.sin(phase * 0.5 + 1) * sway;
    }
    camera.lookAt(swayLook);
    camera.rotateZ(lens.roll);
    if (Math.abs(camera.fov - lens.fov) > 1e-4) {
      camera.fov = lens.fov;
      camera.updateProjectionMatrix();
    }

    storyState.camera.position.copy(pos);
    storyState.camera.lookAt.copy(look);
    storyState.camera.settled =
      pos.distanceTo(base.position) < RIG.settleEpsilon &&
      look.distanceTo(base.lookAt) < RIG.settleEpsilon;
  });

  return null;
}
