import { describe, expect, it } from 'vitest';
import {
  buildCameraPath,
  catmullRomScalar,
  createPose,
  progressToU,
  sampleCameraPath,
  segmentAt,
} from './cameraPath';
import { CAMERA_KEYFRAMES, type CameraKeyframe } from './timeline';

const path = buildCameraPath(CAMERA_KEYFRAMES);

describe('progressToU', () => {
  it('is exact at keyframes', () => {
    const ats = path.ats;
    ats.forEach((at, i) => expect(progressToU(ats, at)).toBeCloseTo(i / (ats.length - 1), 12));
  });
  it('is monotonic and clamped', () => {
    let last = -1;
    for (let p = -0.1; p <= 1.1; p += 0.001) {
      const u = progressToU(path.ats, p);
      expect(u).toBeGreaterThanOrEqual(last);
      expect(u).toBeGreaterThanOrEqual(0);
      expect(u).toBeLessThanOrEqual(1);
      last = u;
    }
  });
});

describe('segmentAt', () => {
  it('finds the segment and local t', () => {
    expect(segmentAt([0, 0.5, 1], 0.25)).toEqual({ i: 0, t: 0.5 });
    expect(segmentAt([0, 0.5, 1], 0.5)).toEqual({ i: 1, t: 0 });
    expect(segmentAt([0, 0.5, 1], 1)).toEqual({ i: 1, t: 1 });
  });
});

describe('sampleCameraPath', () => {
  it('passes exactly through every keyframe', () => {
    const pose = createPose();
    for (const k of CAMERA_KEYFRAMES) {
      sampleCameraPath(path, k.at, pose);
      expect(pose.position.x).toBeCloseTo(k.position[0], 6);
      expect(pose.position.y).toBeCloseTo(k.position[1], 6);
      expect(pose.position.z).toBeCloseTo(k.position[2], 6);
      expect(pose.lookAt.z).toBeCloseTo(k.lookAt[2], 6);
      expect(pose.fov).toBeCloseTo(k.fov, 6);
      expect(pose.roll).toBeCloseTo(k.roll, 6);
    }
  });

  it('is continuous: no jumps across segment boundaries', () => {
    // Max per-step movement must stay small and never spike at a keyframe boundary.
    const pose = createPose();
    const prev = createPose();
    sampleCameraPath(path, 0, prev);
    const step = 0.0005;
    const deltas: number[] = [];
    for (let p = step; p <= 1 + 1e-9; p += step) {
      sampleCameraPath(path, p, pose);
      deltas.push(pose.position.distanceTo(prev.position));
      prev.position.copy(pose.position);
    }
    const max = Math.max(...deltas);
    // Neighbouring steps never differ by more than a smooth curve allows (no teleport).
    for (let i = 1; i < deltas.length; i++) {
      expect(Math.abs(deltas[i]! - deltas[i - 1]!)).toBeLessThan(max * 0.5 + 1e-6);
    }
    expect(max).toBeLessThan(1);
  });

  it('reverses exactly: sampling is a pure function of progress', () => {
    const a = createPose();
    const b = createPose();
    sampleCameraPath(path, 0.437, a);
    sampleCameraPath(path, 0.9, b);
    sampleCameraPath(path, 0.437, b);
    expect(b.position.equals(a.position)).toBe(true);
    expect(b.fov).toBe(a.fov);
  });

  it('allocates nothing per sample (writes into the given pose)', () => {
    const pose = createPose();
    const ref = pose.position;
    sampleCameraPath(path, 0.5, pose);
    expect(pose.position).toBe(ref);
  });
});

describe('buildCameraPath', () => {
  it('rejects unsorted keyframes', () => {
    const k = CAMERA_KEYFRAMES[0]!;
    const bad: CameraKeyframe[] = [k, { ...k, at: 0 }];
    expect(() => buildCameraPath(bad)).toThrow();
  });
});

describe('catmullRomScalar', () => {
  it('interpolates through the control values', () => {
    const v = [10, 20, 40, 30];
    expect(catmullRomScalar(v, 1, 0)).toBe(20);
    expect(catmullRomScalar(v, 1, 1)).toBe(40);
    expect(catmullRomScalar(v, 0, 0)).toBe(10);
  });
});
