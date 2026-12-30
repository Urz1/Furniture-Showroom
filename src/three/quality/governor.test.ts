import { describe, expect, it } from 'vitest';
import { TIER_GOVERNOR } from '@/three/config';
import { capTier, judgeWindow, lowerTier } from './governor';

describe('tier governor', () => {
  it('steps down one tier at a time and stops at low', () => {
    expect(lowerTier('high')).toBe('medium');
    expect(lowerTier('medium')).toBe('low');
    expect(lowerTier('low')).toBeNull();
  });

  it('caps a detected tier at the saved one', () => {
    expect(capTier('high', 'low')).toBe('low');
    expect(capTier('low', 'medium')).toBe('low');
    expect(capTier('medium', null)).toBe('medium');
  });

  it('drops only after enough slow windows in a row at the lowest resolution', () => {
    let stuck = 0;
    for (let i = 1; i < TIER_GOVERNOR.windows; i++) {
      const r = judgeWindow(stuck, true, true);
      expect(r.drop).toBe(false);
      stuck = r.stuck;
    }
    expect(judgeWindow(stuck, true, true)).toEqual({ stuck: 0, drop: true });
    // A fast window, or a slow one above the floor, starts the count again.
    expect(judgeWindow(stuck, false, true).stuck).toBe(0);
    expect(judgeWindow(stuck, true, false).stuck).toBe(0);
  });
});
