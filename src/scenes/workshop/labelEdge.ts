/** Keeping the diagram's HTML labels on screen (pure, unit-tested). */

/** How far (px) a label of width `w` centred at `x` must move to stay inside a `screen`-wide
 *  view with `margin` on each side (0 when it fits; centred when it is wider than the room). */
export function edgeShift(x: number, w: number, screen: number, margin: number): number {
  const room = screen - 2 * margin;
  if (w >= room) return screen / 2 - x;
  const left = x - w / 2;
  const right = x + w / 2;
  if (left < margin) return margin - left;
  if (right > screen - margin) return screen - margin - right;
  return 0;
}
