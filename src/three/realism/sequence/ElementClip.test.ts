import { describe, expect, it } from 'vitest';
import { clipLayerSize } from './ElementClip';

describe('clipLayerSize', () => {
  it('keeps a clip that already fits', () => {
    expect(clipLayerSize(640, 360, 800)).toEqual([640, 360]);
  });

  it('scales a wide clip down to the cap, keeping its aspect in even pixels', () => {
    const [w, h] = clipLayerSize(1920, 1080, 800);
    expect(w).toBe(800);
    expect(h % 2).toBe(0);
    expect(Math.abs(w / h - 1920 / 1080)).toBeLessThan(0.01);
  });

  it('never returns a zero or odd size', () => {
    const [w, h] = clipLayerSize(4001, 3, 480);
    expect((w % 2) + (h % 2)).toBe(0);
    expect(h).toBeGreaterThanOrEqual(2);
  });
});
