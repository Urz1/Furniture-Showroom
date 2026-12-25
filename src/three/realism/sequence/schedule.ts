/**
 * Pure scheduling for scroll-scrubbed frame sequences (no DOM, unit-tested).
 *
 * Two caches, so scrubbing never waits on the network and memory stays bounded:
 * - encoded: the compressed frame files (AVIF/WebP, tens of KB each), fetched in progressive order
 *   (every 8th frame first, then every 4th, 2nd, 1st) and kept up to a byte cap;
 * - decoded: ImageBitmaps (width x height x 4 bytes each) for a window around the playhead, sized
 *   by the tier's decoded-memory cap. The window leans in the direction of travel but always keeps
 *   frames behind the playhead, so scrolling back is as smooth as scrolling forward.
 */

/** Frame index for a progress value in [0, 1]. */
export function frameForProgress(progress: number, frameCount: number): number {
  const p = Math.min(1, Math.max(0, Number.isFinite(progress) ? progress : 0));
  return Math.round(p * (frameCount - 1));
}

/**
 * Fetch order: every `stride`th frame (plus the last), then the frames halfway between, and so on
 * down to every frame. A partly loaded sequence therefore covers the whole range coarsely.
 */
export function progressiveOrder(frameCount: number, stride = 8): number[] {
  const order: number[] = [];
  const seen = new Uint8Array(frameCount);
  const push = (i: number) => {
    if (i >= 0 && i < frameCount && !seen[i]) {
      seen[i] = 1;
      order.push(i);
    }
  };
  let s = Math.max(1, stride);
  for (let i = 0; i < frameCount; i += s) push(i);
  push(frameCount - 1);
  while (s > 1) {
    const half = Math.max(1, Math.floor(s / 2));
    for (let i = half; i < frameCount; i += s) push(i);
    s = half;
  }
  for (let i = 0; i < frameCount; i++) push(i);
  return order;
}

/**
 * Nearest index (to `target`) for which `has(i)` is true, or -1. On a tie the frame on the side we
 * are moving towards wins (direction > 0: later frames), so a scrub never steps backwards.
 */
export function nearestAvailable(
  target: number,
  frameCount: number,
  has: (i: number) => boolean,
  direction = 0,
): number {
  if (has(target)) return target;
  for (let d = 1; d < frameCount; d++) {
    const a = target + (direction < 0 ? -d : d);
    const b = target + (direction < 0 ? d : -d);
    if (a >= 0 && a < frameCount && has(a)) return a;
    if (b >= 0 && b < frameCount && has(b)) return b;
  }
  return -1;
}

/** Share of the decoded window placed ahead of the playhead while moving (the rest stays behind). */
export const AHEAD_SHARE = 0.65;

/**
 * Frames the decoded cache should hold, nearest first: `capacity` frames around `target`.
 * Moving: AHEAD_SHARE of them ahead; still: symmetric. Every frame is listed at most once.
 */
export function decodeWindow(
  target: number,
  frameCount: number,
  capacity: number,
  direction: number,
): number[] {
  const n = Math.max(1, Math.min(capacity, frameCount));
  const aheadShare = direction === 0 ? 0.5 : AHEAD_SHARE;
  let ahead = Math.round((n - 1) * aheadShare);
  let behind = n - 1 - ahead;
  const sign = direction < 0 ? -1 : 1;
  // Clamp at the ends of the sequence: give unused slots to the other side.
  const room = (s: number) => (s > 0 ? frameCount - 1 - target : target);
  const roomAhead = room(sign);
  const roomBehind = room(-sign);
  if (ahead > roomAhead) {
    behind += ahead - roomAhead;
    ahead = roomAhead;
  }
  if (behind > roomBehind) {
    ahead = Math.min(roomAhead, ahead + behind - roomBehind);
    behind = roomBehind;
  }
  const out = [target];
  for (let d = 1; out.length < n && (d <= ahead || d <= behind); d++) {
    if (d <= ahead) out.push(target + sign * d);
    if (d <= behind && out.length < n) out.push(target - sign * d);
  }
  return out;
}

/** How many decoded frames fit in a memory cap. */
export function decodedCapacity(width: number, height: number, capBytes: number): number {
  return Math.max(2, Math.floor(capBytes / (width * height * 4)));
}

/**
 * Which cached entries to drop to get under `capBytes`: the ones farthest from `target` first,
 * never anything in `keep`.
 */
export function evictFarthest(
  entries: ReadonlyMap<number, number>,
  capBytes: number,
  target: number,
  keep: ReadonlySet<number>,
): number[] {
  let total = 0;
  for (const bytes of entries.values()) total += bytes;
  if (total <= capBytes) return [];
  const candidates = [...entries.keys()]
    .filter((i) => !keep.has(i))
    .sort((a, b) => Math.abs(b - target) - Math.abs(a - target));
  const drop: number[] = [];
  for (const i of candidates) {
    if (total <= capBytes) break;
    total -= entries.get(i) ?? 0;
    drop.push(i);
  }
  return drop;
}
