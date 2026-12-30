import { describe, expect, it } from 'vitest';
import { coverPoint, parseAspect } from './spots';

describe('coverPoint', () => {
  const centre = { x: 0.5, y: 0.5 };

  it('leaves a point alone when the box has the photo’s shape', () => {
    expect(coverPoint({ x: 0.3, y: 0.7 }, 1.5, 1.5, centre)).toEqual({ x: 0.3, y: 0.7 });
  });

  it('spreads a point out when the sides are cut', () => {
    // A 2:1 photo in a square box shows its middle half.
    expect(coverPoint({ x: 0.5, y: 0.4 }, 2, 1, centre)).toEqual({ x: 0.5, y: 0.4 });
    expect(coverPoint({ x: 0.375, y: 0.4 }, 2, 1, centre)!.x).toBeCloseTo(0.25);
  });

  it('follows the focal point', () => {
    // Focal at the left edge: the left half shows, so x doubles.
    expect(coverPoint({ x: 0.2, y: 0.5 }, 2, 1, { x: 0, y: 0.5 })!.x).toBeCloseTo(0.4);
    // A tall photo in a square box, focal at the bottom: the lower half shows.
    expect(coverPoint({ x: 0.5, y: 0.75 }, 0.5, 1, { x: 0.5, y: 1 })!.y).toBeCloseTo(0.5);
  });

  it('drops points the crop cuts off, or leaves at the edge', () => {
    expect(coverPoint({ x: 0.1, y: 0.5 }, 2, 1, centre)).toBeNull();
    expect(coverPoint({ x: 0.5, y: 0.02 }, 1, 1, centre)).toBeNull();
  });
});

describe('parseAspect', () => {
  it('reads CSS aspect ratios', () => {
    expect(parseAspect('4 / 5')).toBeCloseTo(0.8);
    expect(parseAspect('21/9')).toBeCloseTo(21 / 9);
    expect(() => parseAspect('wide')).toThrow();
  });
});
