import { describe, expect, it } from 'vitest';
import { FOREST } from '@/scenes/forest/config';
import { groundHeight } from '@/scenes/forest/layout';
import {
  createTrunkGeometry,
  trunkSection,
  trunkShape,
  trunkSpine,
} from '@/scenes/forest/trunkGeometry';
import { WORKSHOP } from '@/scenes/workshop/config';
import { rangeProgress } from '@/story/chapters';
import { buildCameraPath, createPose, sampleCameraPath } from '@/story/cameraPath';
import { buildMasterTimeline } from '@/story/masterTimeline';
import { storyState } from '@/story/storyState';
import { CAMERA_KEYFRAMES, GRAIN_SURFACE, GRAIN_TIMING, HANDOVER } from '@/story/timeline';
import { GRAIN } from './config';
import { macroDetailAt } from './GrainDriver';

const MM = 0.001;
const h = FOREST.hero;
const heroSeed = FOREST.seed + 7; // HeroTree's HERO_SEED_OFFSET

describe('the shared wood surface', () => {
  it('is the hero tree cut face: on the trunk axis at the cut height', () => {
    const [px, pz] = trunkSpine(trunkShape(heroSeed), h.height, h.cutHeight);
    expect(Math.abs(h.x + px - GRAIN_SURFACE[0])).toBeLessThan(MM);
    expect(Math.abs(groundHeight(h.x, h.z) + h.cutHeight - GRAIN_SURFACE[1])).toBeLessThan(MM);
    expect(Math.abs(h.z + pz - GRAIN_SURFACE[2])).toBeLessThan(MM);
  });

  it('keeps the macro patch inside both the cut face and the plank top', () => {
    const trunk = createTrunkGeometry({
      radius: h.radius,
      height: h.height,
      seed: heroSeed,
      radialSegments: h.radialSegments,
    });
    const [px, pz] = trunkSpine(trunkShape(heroSeed), h.height, h.cutHeight);
    const rim = trunkSection(trunk, h.cutHeight);
    const minRadius = Math.min(...rim.map(([x, z]) => Math.hypot(x - px, z - pz))) * h.woodFraction;
    const { x, z } = GRAIN.macroPatch;
    for (const cx of x)
      for (const cz of z) expect(Math.hypot(cx, cz)).toBeLessThan(minRadius - 0.05);
    const [w, , l] = WORKSHOP.plank.size;
    for (const cx of x) expect(Math.abs(cx)).toBeLessThan(w / 2 - 0.02);
    for (const cz of z) expect(Math.abs(cz - WORKSHOP.plank.offsetZ)).toBeLessThan(l / 2 - 0.1);
    trunk.dispose();
  });
});

describe('dive camera path', () => {
  const path = buildCameraPath(CAMERA_KEYFRAMES);
  const pose = createPose();

  it('never dips below the wood or jumps between 0.16 and 0.30', () => {
    let prev: [number, number, number] | null = null;
    for (let p = 0.16; p <= 0.3 + 1e-9; p += 0.0005) {
      sampleCameraPath(path, p, pose);
      const { x, y, z } = pose.position;
      expect(y).toBeGreaterThan(GRAIN_SURFACE[1] + 0.03);
      if (prev) expect(Math.hypot(x - prev[0], y - prev[1], z - prev[2])).toBeLessThan(0.08);
      prev = [x, y, z];
    }
  });

  // 10-15 cm, not the first 4-5 cm: the real board photo (src/scenes/forest/plates) and the plank's
  // copy of it stay near 1:1 pixels there.
  it('is close over the patch (about 8-16 cm) during the hand-over', () => {
    for (const r of [HANDOVER.high, HANDOVER.low]) {
      for (const p of [r.start, (r.start + r.end) / 2, r.end]) {
        sampleCameraPath(path, p, pose);
        const dy = pose.position.y - GRAIN_SURFACE[1];
        expect(dy).toBeGreaterThan(0.08);
        expect(dy).toBeLessThan(0.16);
        const dx = pose.lookAt.x - GRAIN_SURFACE[0];
        const dz = pose.lookAt.z - GRAIN_SURFACE[2];
        expect(dx).toBeGreaterThanOrEqual(GRAIN.macroPatch.x[0]);
        expect(dx).toBeLessThanOrEqual(GRAIN.macroPatch.x[1]);
        expect(dz).toBeGreaterThanOrEqual(GRAIN.macroPatch.z[0]);
        expect(dz).toBeLessThanOrEqual(GRAIN.macroPatch.z[1]);
      }
    }
  });
});

describe('grain timing', () => {
  const tl = buildMasterTimeline();
  const at = (p: number) => {
    tl.progress(p);
    return { ...storyState.scenes.grain };
  };

  it('ramps every value monotonically to its end value within its range', () => {
    let prev = at(0.16);
    for (let p = 0.16; p <= 0.3 + 1e-9; p += 0.002) {
      const v = at(p);
      for (const k of ['fell', 'slice', 'drift', 'forestDim', 'warmth', 'workshopLight'] as const)
        expect(v[k]).toBeGreaterThanOrEqual(prev[k] - 1e-9);
      prev = v;
    }
    const end = at(0.3);
    expect(end.fell).toBe(1);
    expect(end.slice).toBe(1);
    expect(end.drift).toBe(1);
    expect(end.workshopLight).toBe(1);
    expect(end.macroLight).toBe(0);
    expect(at(0.22).dof).toBe(1);
    expect(at(0.3).dof).toBe(0);
  });

  it('has the slice turned and the macro light up through the hand-over', () => {
    for (const r of [HANDOVER.high, HANDOVER.low]) {
      expect(r.start).toBeGreaterThan(GRAIN_TIMING.macroIn.end);
      expect(r.end).toBeLessThan(GRAIN_TIMING.macroOut.start);
      expect(at(r.start).slice).toBeGreaterThan(0.75);
    }
  });

  it('has the mask at 0 before the window and 1 after it', () => {
    for (const r of [HANDOVER.high, HANDOVER.low]) {
      expect(rangeProgress(r.start - 0.001, r)).toBe(0);
      expect(rangeProgress(r.end + 0.001, r)).toBe(1);
    }
    expect(HANDOVER.low.start).toBeGreaterThanOrEqual(HANDOVER.high.start);
    expect(HANDOVER.low.end).toBeLessThanOrEqual(HANDOVER.high.end);
  });

  it('raises macro detail as the camera nears the wood', () => {
    expect(macroDetailAt(GRAIN.macroDetail.far + 1)).toBe(0);
    expect(macroDetailAt(GRAIN.macroDetail.near)).toBe(1);
    expect(macroDetailAt(0.2)).toBeGreaterThan(macroDetailAt(0.4));
  });
});
