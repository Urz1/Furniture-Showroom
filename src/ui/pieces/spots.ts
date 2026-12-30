/**
 * Where a point on a photo lands once the photo is cropped to fill a box (object-fit: cover,
 * with object-position at the photo's focal point, as PieceImage draws it). Used to place the
 * spot dots on the lead plates, whose box is a different shape on phones and on desktop.
 */

export interface Point {
  x: number;
  y: number;
}

/** Spots closer than this to an edge of the box (0..1) are left out: half a dot would show. */
export const SPOT_EDGE = 0.06;

/** "4 / 5" -> 0.8 (width over height). */
export function parseAspect(aspect: string): number {
  const [w, h] = aspect.split('/').map((n) => Number(n.trim()));
  if (!w || !h) throw new Error(`Bad aspect "${aspect}"`);
  return w / h;
}

/**
 * The point `p` (0..1 of the whole photo) in a box of aspect `box` filled by a photo of aspect
 * `photo` cropped around `focal`, or null when the crop cuts it off (or leaves it at the edge).
 */
export function coverPoint(p: Point, photo: number, box: number, focal: Point): Point | null {
  let x = p.x;
  let y = p.y;
  if (photo > box) {
    // Wider than the box: the sides are cut. CSS puts the focal share of the overflow on the left.
    const shown = box / photo;
    x = (p.x - (1 - shown) * focal.x) / shown;
  } else if (photo < box) {
    const shown = photo / box;
    y = (p.y - (1 - shown) * focal.y) / shown;
  }
  const inside = (v: number) => v >= SPOT_EDGE && v <= 1 - SPOT_EDGE;
  return inside(x) && inside(y) ? { x, y } : null;
}
