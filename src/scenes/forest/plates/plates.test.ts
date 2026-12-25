import { Vector4 } from 'three';
import { describe, expect, it } from 'vitest';
import { PLATE_TIMING } from '@/story/timeline';
import { PLATES, type PhotoPlacement } from './config';
import { placementRows } from './plateMaterial';
import { walkShare } from './walk';

const uvAt = (p: PhotoPlacement, aspect: number, x: number, z: number) => {
  const r0 = new Vector4();
  const r1 = new Vector4();
  placementRows(p, aspect, r0, r1);
  return [r0.x * x + r0.y * z + r0.z, r1.x * x + r1.y * z + r1.z];
};

describe('forest walk', () => {
  it('starts at the first frame, ends at the last, and never runs backwards', () => {
    expect(walkShare(PLATE_TIMING.walk.start)).toBeCloseTo(0, 6);
    expect(walkShare(PLATE_TIMING.walk.end)).toBeCloseTo(1, 6);
    let prev = -1;
    for (let p = 0; p <= PLATE_TIMING.walk.end; p += 0.002) {
      const s = walkShare(p);
      expect(s).toBeGreaterThanOrEqual(prev);
      prev = s;
    }
  });

  it('slows into the hero tree like the camera path', () => {
    const { end } = PLATE_TIMING.walk;
    const early = walkShare(0.02) - walkShare(0);
    const late = walkShare(end) - walkShare(end - 0.02);
    expect(late).toBeLessThan(early * 0.6);
  });
});

describe('photo placement on the cut plane', () => {
  it('puts the photo point `uv` at `at`', () => {
    for (const p of [PLATES.photos.end, PLATES.photos.macro, PLATES.photos.board]) {
      const [u, v] = uvAt(p, 1.5, p.at[0], p.at[1]);
      expect(u).toBeCloseTo(p.uv[0], 9);
      expect(v).toBeCloseTo(p.uv[1], 9);
    }
  });

  it('covers `width` metres across u, and turns counter-clockwise with angle', () => {
    const flat = { uv: [0, 0], at: [0, 0], width: 2, angle: 0 } as const;
    expect(uvAt(flat, 1, 2, 0)[0]).toBeCloseTo(1, 9);
    expect(uvAt(flat, 1, 0, 2)[1]).toBeCloseTo(1, 9);
    const quarter = { ...flat, angle: Math.PI / 2 };
    // +x on the plane runs toward the top of the photo (v decreasing).
    const [u, v] = uvAt(quarter, 1, 1, 0);
    expect(u).toBeCloseTo(0, 9);
    expect(v).toBeCloseTo(-0.5, 9);
  });

  it('keeps the macro glide inside the macro and board photos', () => {
    const inside = (p: PhotoPlacement, aspect: number, x: number, z: number) => {
      const [u, v] = uvAt(p, aspect, x, z);
      return u! > 0 && u! < 1 && v! > 0 && v! < 1;
    };
    // The deepest dive frame looks at about (0.03..0.06, -0.01..0.02): the macro photo is there.
    for (const [x, z] of [
      [0.02, 0.0],
      [0.06, -0.01],
      [0.1, 0.03],
    ] as const)
      expect(inside(PLATES.photos.macro, 3072 / 5472, x, z)).toBe(true);
    // The hand-over looks at about (0.06, -0.035..-0.065): the board photo is there.
    for (const [x, z] of [
      [0.0, -0.05],
      [0.12, -0.1],
      [0.06, 0.02],
    ] as const)
      expect(inside(PLATES.photos.board, 1, x, z)).toBe(true);
  });
});
