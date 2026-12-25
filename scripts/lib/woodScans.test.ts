import { describe, expect, it } from 'vitest';
import { meanLinear, minEdgeDistance, scanFile, SCAN_SIZES, srgbToLinear } from './woodScans';

describe('wood scan build', () => {
  it('decodes sRGB to linear', () => {
    expect(srgbToLinear(0)).toBe(0);
    expect(srgbToLinear(1)).toBeCloseTo(1, 6);
    expect(srgbToLinear(0.5)).toBeCloseTo(0.214, 3);
  });

  it('averages colour inside the mask only', () => {
    const rgb = new Uint8Array([255, 255, 255, 0, 0, 0]);
    expect(meanLinear(rgb, new Uint8Array([255, 0]))).toEqual([1, 1, 1]);
    expect(meanLinear(rgb, null)[0]).toBeCloseTo(0.5, 6);
  });

  it('measures the shortest distance from a point to the mask edge', () => {
    const size = 64;
    const mask = new Uint8Array(size * size);
    // A disc of radius 20 px at (32, 32).
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) if (Math.hypot(x - 32, y - 32) <= 20) mask[y * size + x] = 255;
    expect(minEdgeDistance(mask, size, [32, 32])).toBeCloseTo(21 / size, 1);
    // Off-centre by 8 px: the near edge is 12 px away.
    expect(minEdgeDistance(mask, size, [40, 32])).toBeCloseTo(13 / size, 1);
  });

  it('names files by id, kind and size, largest size first', () => {
    expect(scanFile('end', 'data', 2048)).toBe('end-data-2048.avif');
    expect(SCAN_SIZES[0]).toBeGreaterThan(SCAN_SIZES[1]);
  });
});
