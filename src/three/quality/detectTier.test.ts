import { describe, expect, it } from 'vitest';
import {
  capForMobile,
  gpuTierToTier,
  heuristicTier,
  hintTier,
  parseTierOverride,
} from './detectTier';
import { TIERS, TIER_SETTINGS } from './tiers';

describe('parseTierOverride', () => {
  it('reads a valid ?tier', () => {
    expect(parseTierOverride('?tier=low')).toBe('low');
    expect(parseTierOverride('?debug&tier=high')).toBe('high');
  });
  it('ignores missing or invalid values', () => {
    expect(parseTierOverride('')).toBeNull();
    expect(parseTierOverride('?tier=ultra')).toBeNull();
    expect(parseTierOverride('?tier=LOW')).toBeNull();
  });
});

describe('hintTier', () => {
  it('forces low on Save-Data', () => expect(hintTier({ saveData: true })).toBe('low'));
  it('has no opinion otherwise', () => expect(hintTier({})).toBeNull());
});

describe('heuristicTier', () => {
  it('is low on weak devices', () => {
    expect(heuristicTier({ deviceMemoryGb: 2, cores: 8 })).toBe('low');
    expect(heuristicTier({ deviceMemoryGb: 8, cores: 4 })).toBe('low');
  });
  it('is high on strong desktops', () => {
    expect(heuristicTier({ deviceMemoryGb: 8, cores: 12, isMobile: false })).toBe('high');
  });
  it('never gives mobile high', () => {
    expect(heuristicTier({ deviceMemoryGb: 8, cores: 8, isMobile: true })).toBe('medium');
  });
  it('defaults to medium with no data', () => expect(heuristicTier({})).toBe('medium'));
});

describe('gpuTierToTier', () => {
  it('maps detect-gpu tiers', () => {
    expect([0, 1, 2, 3].map(gpuTierToTier)).toEqual(['low', 'low', 'medium', 'high']);
    expect(gpuTierToTier(9)).toBe('medium');
  });
});

describe('TIER_SETTINGS', () => {
  it('scales monotonically from low to high', () => {
    const [low, medium, high] = TIERS.map((t) => TIER_SETTINGS[t]);
    expect(low!.dpr[1]).toBeLessThanOrEqual(medium!.dpr[1]);
    expect(medium!.dpr[1]).toBeLessThanOrEqual(high!.dpr[1]);
    expect(low!.particleScale).toBeLessThan(high!.particleScale);
    expect(low!.depthOfField).toBe(false);
  });
});

describe('capForMobile', () => {
  it('keeps phones at medium at most', () => {
    expect(capForMobile('high', true)).toBe('medium');
    expect(capForMobile('medium', true)).toBe('medium');
    expect(capForMobile('low', true)).toBe('low');
  });
  it('leaves desktops alone', () => expect(capForMobile('high', false)).toBe('high'));
});
