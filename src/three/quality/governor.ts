/**
 * The last resort for weak devices: when frames stay slow even at the lowest resolution the tier
 * allows (AdaptiveResolution), the tier steps down once (high -> medium -> low) and the visit
 * keeps it (sessionStorage), so the next page load starts there instead of stuttering again.
 * A tier set by hand (?tier=, the debug panel) is never changed.
 */
import { TIER_GOVERNOR as G } from '@/three/config';
import { isTier, TIERS, type Tier } from './tiers';

/** sessionStorage key of the tier the governor stepped down to. */
export const GOVERNOR_KEY = 'maika-tier-cap';

/** The tier below `tier`, or null at the bottom. */
export function lowerTier(tier: Tier): Tier | null {
  const i = TIERS.indexOf(tier);
  return i > 0 ? TIERS[i - 1]! : null;
}

/** `tier` capped at `cap` (the lower of the two). */
export function capTier(tier: Tier, cap: Tier | null): Tier {
  if (!cap) return tier;
  return TIERS.indexOf(cap) < TIERS.indexOf(tier) ? cap : tier;
}

/**
 * Counts measuring windows: a slow window at the lowest resolution adds one, any other window
 * starts again. Returns the new count and whether to step down now.
 */
export function judgeWindow(
  stuck: number,
  slowWindow: boolean,
  atFloor: boolean,
): { stuck: number; drop: boolean } {
  const next = slowWindow && atFloor ? stuck + 1 : 0;
  return next >= G.windows ? { stuck: 0, drop: true } : { stuck: next, drop: false };
}

/** The cap the governor saved this visit, if any. */
export function savedCap(): Tier | null {
  try {
    const v = window.sessionStorage.getItem(GOVERNOR_KEY);
    return isTier(v) ? v : null;
  } catch {
    return null;
  }
}

export function saveCap(tier: Tier): void {
  try {
    window.sessionStorage.setItem(GOVERNOR_KEY, tier);
  } catch {
    // Private mode without storage: the step down still holds for this page.
  }
}
