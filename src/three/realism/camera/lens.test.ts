import { describe, expect, it } from 'vitest';
import { PerspectiveCamera } from 'three';
import { applyLens, cocMm, cocPx } from './lens';

describe('thin lens', () => {
  it('is sharp at the focus distance and blurs either side', () => {
    expect(cocMm(50, 2.8, 2, 2)).toBeCloseTo(0, 9);
    expect(cocMm(50, 2.8, 2, 1)).toBeGreaterThan(0);
    expect(cocMm(50, 2.8, 2, 10)).toBeGreaterThan(0);
  });

  it('matches the textbook value: 50 mm f/2.8 at 2 m, background at infinity', () => {
    // Background blur at infinity -> f^2 / (N (s - f)) = 2500 / (2.8 * 1950) = 0.458 mm.
    expect(cocMm(50, 2.8, 2, 1e6)).toBeCloseTo(0.4579, 3);
  });

  it('stopping down shrinks the blur in proportion', () => {
    const wide = cocMm(50, 2, 2, 5);
    const narrow = cocMm(50, 8, 2, 5);
    expect(wide / narrow).toBeCloseTo(4, 6);
  });

  it('converts to pixels via the sensor height', () => {
    // Full frame (24 mm tall) on a 1080 px tall view.
    expect(cocPx(50, 2.8, 2, 1e6, 24, 1080)).toBeCloseTo((0.4579 / 24) * 1080, 0);
  });

  it('gives the shared camera a full-frame sensor, so focal lengths are real', () => {
    const cam = new PerspectiveCamera(39.6, 1.5, 0.1, 100);
    applyLens(cam);
    expect(cam.filmGauge).toBe(36);
    // 39.6 degrees vertical on a 24 mm tall sensor ~ 33 mm lens.
    expect(cam.getFilmHeight()).toBeCloseTo(24, 6);
    expect(cam.getFocalLength()).toBeCloseTo(33.3, 0);
  });
});
