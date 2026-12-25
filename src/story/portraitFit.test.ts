import { describe, expect, it } from 'vitest';
import { portraitFit } from './portraitFit';

const RAD = Math.PI / 180;
/** Horizontal half-angle tangent seen from `distance` x the original distance. */
const horizontal = (fov: number, aspect: number, distance: number) =>
  Math.tan((fov / 2) * RAD) * aspect * distance;

describe('portraitFit', () => {
  const out = { fov: 0, distance: 0 };

  it('leaves wide screens alone', () => {
    expect(portraitFit(45, 16 / 9, 1.3, 58, 1, out)).toEqual({ fov: 45, distance: 1 });
  });

  it('matches the design horizontal view on a phone (390 x 844)', () => {
    const aspect = 390 / 844;
    const r = portraitFit(45, aspect, 1.3, 58, 1, out);
    expect(r.fov).toBeCloseTo(58, 6);
    expect(r.distance).toBeGreaterThan(1);
    expect(horizontal(r.fov, aspect, r.distance)).toBeCloseTo(horizontal(45, 1.3, 1), 6);
  });

  it('only widens the lens when that is enough', () => {
    const r = portraitFit(45, 1.2, 1.3, 58, 1, out);
    expect(r.distance).toBe(1);
    expect(horizontal(r.fov, 1.2, 1)).toBeCloseTo(horizontal(45, 1.3, 1), 6);
  });

  it('blends in by weight', () => {
    const r = portraitFit(45, 0.5, 1.3, 58, 0, out);
    expect(r).toEqual({ fov: 45, distance: 1 });
    expect(portraitFit(45, 0.5, 1.3, 58, 0.5, out).fov).toBeCloseTo(51.5, 6);
  });
});
