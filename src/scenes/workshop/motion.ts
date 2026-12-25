/**
 * Workshop motion as pure functions of beat progress (0..1), so scrubbing backwards reverses
 * exactly and nothing drifts when the scroll stops.
 */
import { WORKSHOP } from './config';

const clamp01 = (t: number) => Math.min(Math.max(t, 0), 1);
const smooth = (t: number) => t * t * (3 - 2 * t);

/**
 * Plank height offset (m, <= 0) on BEATS.plankDrop: the board is set down onto the bench on a
 * weighted ease (slow away, slow in, a firm landing) and rests there: no bounce. Never below the
 * bench (-drop).
 */
export function plankDropOffset(beat: number): number {
  const { drop, lower } = WORKSHOP.plank;
  const t = clamp01(beat / lower);
  const k = t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
  return -drop * k;
}

/** Clamp tightening 0..1 on BEATS.clamp (eased). */
export function clampAmount(beat: number): number {
  return smooth(clamp01(beat));
}

/** Blade x offset (m) along the cut on BEATS.saw: linear in progress, so the scroll IS the saw. */
export function sawX(beat: number): number {
  const [a, b] = WORKSHOP.saw.travel;
  return a + (b - a) * clamp01(beat);
}
