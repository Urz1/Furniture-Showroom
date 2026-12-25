import { describe, expect, it } from 'vitest';
import { BEATS, CAMERA_KEYFRAMES, CAMERA_OVERRIDES, GRAIN_SURFACE } from '@/story/timeline';
import { WORKSHOP, WORKSHOP_TIERS } from './config';
import {
  BENCH_TOP_Y,
  CUT_Z,
  FLOOR_Y,
  LONG_PIECE_Z,
  PLANK_REST_TOP_Y,
  TABLE_TOP_Y,
  WINDOW_DIR,
} from './layout';
import { clampAmount, plankDropOffset, sawX } from './motion';

const samples = (n: number) => Array.from({ length: n + 1 }, (_, i) => i / n);

describe('workshop motion', () => {
  it('plank starts at the hand-over height and comes to rest on the bench', () => {
    expect(plankDropOffset(0)).toBeCloseTo(0, 12);
    expect(plankDropOffset(1)).toBeCloseTo(-WORKSHOP.plank.drop, 6);
  });

  it('plank never sinks into the bench and never rises above its start', () => {
    for (const b of samples(400)) {
      const y = plankDropOffset(b);
      expect(y).toBeGreaterThanOrEqual(-WORKSHOP.plank.drop - 1e-9);
      expect(y).toBeLessThanOrEqual(0);
    }
  });

  it('plank motion is continuous (no frame-to-frame jump)', () => {
    const s = samples(400);
    for (let i = 1; i < s.length; i++) {
      expect(Math.abs(plankDropOffset(s[i]!) - plankDropOffset(s[i - 1]!))).toBeLessThan(0.003);
    }
  });

  it('lands without a bounce: only ever goes down, then rests', () => {
    const s = samples(400);
    for (let i = 1; i < s.length; i++) {
      expect(plankDropOffset(s[i]!)).toBeLessThanOrEqual(plankDropOffset(s[i - 1]!) + 1e-12);
    }
    expect(plankDropOffset(WORKSHOP.plank.lower)).toBeCloseTo(-WORKSHOP.plank.drop, 9);
  });

  it('clamps and saw are pure, monotonic functions of their beat', () => {
    const s = samples(200);
    for (let i = 1; i < s.length; i++) {
      expect(clampAmount(s[i]!)).toBeGreaterThanOrEqual(clampAmount(s[i - 1]!));
      expect(sawX(s[i]!)).toBeLessThan(sawX(s[i - 1]!));
    }
    expect(sawX(0)).toBe(WORKSHOP.saw.travel[0]);
    expect(sawX(1)).toBe(WORKSHOP.saw.travel[1]);
    // Out-of-range beats clamp, so scrolling past either end holds the pose.
    expect(sawX(-1)).toBe(sawX(0));
    expect(sawX(2)).toBe(sawX(1));
  });

  it('the saw travels fully across the plank', () => {
    const half = WORKSHOP.plank.size[0] / 2 + WORKSHOP.saw.blade.radius * 0.6;
    expect(WORKSHOP.saw.travel[0]).toBeGreaterThan(half);
    expect(WORKSHOP.saw.travel[1]).toBeLessThan(-half);
  });
});

describe('workshop layout', () => {
  it('stacks plank on bench on floor', () => {
    expect(PLANK_REST_TOP_Y - WORKSHOP.plank.size[1]).toBeCloseTo(BENCH_TOP_Y, 9);
    expect(BENCH_TOP_Y - FLOOR_Y).toBeCloseTo(WORKSHOP.bench.height, 9);
  });

  it("the set's skylight is a unit direction from above, matching the photo's bright opening", () => {
    expect(Math.hypot(...WINDOW_DIR)).toBeCloseTo(1, 9);
    // Measured from carpentry_shop_02 after the set's yaw: high, from +x, slightly toward -z.
    expect(WINDOW_DIR[1]).toBeGreaterThan(0.5);
    expect(WINDOW_DIR[0]).toBeGreaterThan(0);
  });

  it('beats run in story order inside the workshop range', () => {
    expect(BEATS.plankDrop.start).toBeLessThan(BEATS.clamp.start);
    expect(BEATS.clamp.end).toBeLessThanOrEqual(BEATS.saw.start);
    expect(BEATS.saw.end).toBeLessThanOrEqual(0.42);
  });

  it('camera keyframes are ordered through the workshop', () => {
    const ats = CAMERA_KEYFRAMES.map((k) => k.at);
    for (let i = 1; i < ats.length; i++) expect(ats[i]!).toBeGreaterThan(ats[i - 1]!);
  });

  it('low tier carries fewer particles and no live shadows', () => {
    expect(WORKSHOP_TIERS.low.dust).toBeLessThan(WORKSHOP_TIERS.high.dust);
    expect(WORKSHOP_TIERS.low.sawdust).toBeLessThan(WORKSHOP_TIERS.high.sawdust);
    expect(WORKSHOP_TIERS.low.shadows).toBe(false);
  });
});

/** A keyframe's look-at in the workshop frame (keyframes are written with onSurface). */
const lookAtAt = (at: number) => {
  const k = CAMERA_KEYFRAMES.find((f) => Math.abs(f.at - at) < 1e-6)!;
  return k.lookAt.map((v, i) => v - GRAIN_SURFACE[i]!);
};

describe('workshop camera follows the layout', () => {
  it('the saw shots look at the cut line', () => {
    expect(lookAtAt(0.335)[2]).toBeCloseTo(CUT_Z, 1);
    expect(lookAtAt(0.37)[2]).toBeCloseTo(CUT_Z, 1);
  });

  it('the exploded hold looks at the table centre', () => {
    for (const at of [BEATS.explode.end, BEATS.lockJoints.start]) {
      const [x, , z] = lookAtAt(at);
      expect(x).toBeCloseTo(WORKSHOP.table.centreX, 2);
      expect(z).toBeCloseTo(LONG_PIECE_Z, 2);
    }
  });

  it('the oil macro ends on the table top, before the table transition', () => {
    const end = CAMERA_KEYFRAMES.find((k) => k.at === 0.55)!;
    expect(lookAtAt(0.55)[1]).toBeCloseTo(TABLE_TOP_Y, 2);
    expect(end.position[1] - GRAIN_SURFACE[1]).toBeGreaterThan(TABLE_TOP_Y);
    expect(BEATS.oilPass.end).toBeLessThanOrEqual(0.55);
  });

  it('the orbit hold sits between the explode and the assembly, and the diagram inside it', () => {
    const orbit = CAMERA_OVERRIDES.find((o) => o.id === 'explodedOrbit')!;
    expect(orbit.start).toBeGreaterThanOrEqual(BEATS.explode.start);
    expect(orbit.end).toBeLessThanOrEqual(BEATS.lockJoints.end);
    expect(WORKSHOP.diagram.fadeIn[0]).toBeGreaterThanOrEqual(BEATS.explode.end);
    expect(WORKSHOP.diagram.fadeOut[1]).toBeLessThanOrEqual(BEATS.lockJoints.start);
  });

  it('the bench sinks into shadow but never goes fully dark', () => {
    for (const share of Object.values(WORKSHOP.light.benchDim)) {
      expect(share).toBeGreaterThan(0);
      expect(share).toBeLessThan(1);
    }
  });
});
