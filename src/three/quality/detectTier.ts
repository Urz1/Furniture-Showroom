import { DEFAULT_TIER, isTier, TIERS, type Tier } from './tiers';

/** Query parameter that forces a tier, e.g. /?tier=low. */
export const TIER_QUERY_PARAM = 'tier';

/** Where detect-gpu loads its benchmark JSON from (self-hosted by scripts/copy-gpu-benchmarks.ts). */
export const GPU_BENCHMARKS_URL = '/gpu-benchmarks';

/** Heuristic thresholds used when detect-gpu fails or returns no data. */
const HEURISTIC = {
  /** navigator.deviceMemory (GB) at or below this is "low". */
  lowMemoryGb: 4,
  /** Logical cores at or below this is "low". */
  lowCores: 4,
  /** Desktop with at least this many cores and memory is "high". */
  highCores: 8,
  highMemoryGb: 8,
} as const;

/** detect-gpu tier numbers (0..3) mapped to ours. 0 = blocklisted or no WebGL. */
const GPU_TIER_MAP: Record<number, Tier> = { 0: 'low', 1: 'low', 2: 'medium', 3: 'high' };

export type TierSource = 'default' | 'override' | 'hint' | 'gpu' | 'heuristic' | 'governor';

export interface TierDecision {
  tier: Tier;
  source: TierSource;
}

/** Reads ?tier=low|medium|high. Returns null when absent or invalid. */
export function parseTierOverride(search: string): Tier | null {
  const value = new URLSearchParams(search).get(TIER_QUERY_PARAM);
  return isTier(value) ? value : null;
}

export interface DeviceHints {
  saveData?: boolean;
  deviceMemoryGb?: number;
  cores?: number;
  isMobile?: boolean;
}

/** User-signalled constraints that force "low" before we even look at the GPU. */
export function hintTier(hints: DeviceHints): Tier | null {
  return hints.saveData ? 'low' : null;
}

/** Fallback when detect-gpu cannot answer. */
export function heuristicTier(hints: DeviceHints): Tier {
  const memory = hints.deviceMemoryGb;
  const cores = hints.cores;
  if (
    (memory !== undefined && memory <= HEURISTIC.lowMemoryGb) ||
    (cores !== undefined && cores <= HEURISTIC.lowCores)
  ) {
    return 'low';
  }
  if (
    !hints.isMobile &&
    (cores ?? 0) >= HEURISTIC.highCores &&
    (memory ?? HEURISTIC.highMemoryGb) >= HEURISTIC.highMemoryGb
  ) {
    return 'high';
  }
  return 'medium';
}

export function gpuTierToTier(gpuTier: number): Tier {
  return GPU_TIER_MAP[gpuTier] ?? DEFAULT_TIER;
}

/**
 * Highest tier a phone or tablet gets, whatever its GPU benchmark says. A strong phone GPU scores
 * tier 3 next to laptops, but on a phone it shares the power budget with a 2.5-3x screen, heats
 * and throttles within minutes; on high (shadows, depth of field, light shafts, 2x pixels) the
 * frames then drop and the story stutters under the finger. Medium holds 30+ fps and looks the
 * same at phone size.
 */
export const MOBILE_MAX_TIER: Tier = 'medium';

/** Caps a tier for phones and tablets (MOBILE_MAX_TIER). */
export function capForMobile(tier: Tier, isMobile: boolean | undefined): Tier {
  if (!isMobile) return tier;
  return TIERS.indexOf(tier) > TIERS.indexOf(MOBILE_MAX_TIER) ? MOBILE_MAX_TIER : tier;
}

function readDeviceHints(): DeviceHints {
  const nav = navigator as Navigator & {
    deviceMemory?: number;
    connection?: { saveData?: boolean };
    userAgentData?: { mobile?: boolean };
  };
  return {
    saveData: nav.connection?.saveData,
    deviceMemoryGb: nav.deviceMemory,
    cores: nav.hardwareConcurrency,
    isMobile: nav.userAgentData?.mobile ?? /Android|iPhone|iPad|Mobile/i.test(nav.userAgent),
  };
}

/** Synchronous part: override and hints. Safe to call during the first client render. */
export function detectTierSync(search: string): TierDecision | null {
  const override = parseTierOverride(search);
  if (override) return { tier: override, source: 'override' };
  const hinted = hintTier(readDeviceHints());
  if (hinted) return { tier: hinted, source: 'hint' };
  return null;
}

/**
 * Full detection. detect-gpu is imported dynamically so it lands in the lazy 3D chunk, not in the
 * initial JS. Falls back to the heuristic on any failure.
 */
export async function detectTier(search: string): Promise<TierDecision> {
  const sync = detectTierSync(search);
  if (sync) return sync;
  try {
    const { getGPUTier } = await import('detect-gpu');
    const result = await getGPUTier({ benchmarksURL: GPU_BENCHMARKS_URL });
    if (
      result.type === 'BENCHMARK' ||
      result.type === 'BLOCKLISTED' ||
      result.type === 'WEBGL_UNSUPPORTED'
    ) {
      const isMobile = result.isMobile ?? readDeviceHints().isMobile;
      return { tier: capForMobile(gpuTierToTier(result.tier), isMobile), source: 'gpu' };
    }
  } catch {
    // Network or WebGL failure: use the heuristic below.
  }
  return { tier: heuristicTier(readDeviceHints()), source: 'heuristic' };
}
