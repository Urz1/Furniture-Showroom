/**
 * The tibeb band (src/ui/Tibeb.tsx): an original border drawn after ጥበብ, the woven edge of the
 * habesha kemis and netela. Its vocabulary is the traditional one: doubled edge threads (a
 * pattern repeated is a pattern strengthened), stepped diamonds with a cross at the heart, and
 * small diamonds between. One tile, built here as an SVG string and repeated by CSS, so it costs
 * no request and no script.
 */

/** Thread colours: muted, earthy versions of tibeb's usual gold, red and green. */
export const TIBEB_COLOURS = {
  /** The edge threads and the dots between motifs (Maika's gold, globals.css --brand-gold). */
  gold: '#c4975a',
  /** The large stepped diamonds. */
  red: '#9a4b36',
  /** The small diamonds between them. */
  green: '#4c6e55',
  /** The woven ground and the cross inside each diamond (Maika's cream, --brand-cream). */
  ground: '#dfd2c6',
} as const;

/** Tile size in pattern units: one large diamond per tile. */
const TILE = { w: 24, h: 12 };
/** Large diamond: half-height in rows (steps of one unit) and its centre. */
const DIAMOND_ROWS = 3;
/** Small diamonds at the tile edges: half-height in rows. */
const SMALL_ROWS = 1;

/** Rects for a stepped diamond centred at (cx, cy): one row per unit, narrowing by one step. */
function stepped(cx: number, cy: number, rows: number, fill: string): string {
  let out = '';
  for (let r = -rows; r <= rows; r++) {
    const half = rows + 0.5 - Math.abs(r);
    out += `<rect x="${cx - half}" y="${cy + r - 0.5}" width="${half * 2}" height="1" fill="${fill}"/>`;
  }
  return out;
}

/** The SVG tile. `ground` false leaves the ground clear (the page shows through). */
export function tibebTile(ground: boolean): string {
  const c = TIBEB_COLOURS;
  const { w, h } = TILE;
  const cy = h / 2;
  const body = [
    ground ? `<rect width="${w}" height="${h}" fill="${c.ground}"/>` : '',
    // Doubled edge threads, top and bottom.
    `<rect y="0" width="${w}" height="0.8" fill="${c.gold}"/>`,
    `<rect y="1.6" width="${w}" height="0.45" fill="${c.gold}"/>`,
    `<rect y="${h - 2.05}" width="${w}" height="0.45" fill="${c.gold}"/>`,
    `<rect y="${h - 0.8}" width="${w}" height="0.8" fill="${c.gold}"/>`,
    // The stepped diamond and its cross.
    stepped(w / 2, cy, DIAMOND_ROWS, c.red),
    `<rect x="${w / 2 - 0.5}" y="${cy - 1.5}" width="1" height="3" fill="${c.ground}"/>`,
    `<rect x="${w / 2 - 1.5}" y="${cy - 0.5}" width="3" height="1" fill="${c.ground}"/>`,
    // Small diamonds on the tile edges (halves meet across tiles) and gold dots between.
    stepped(0, cy, SMALL_ROWS, c.green),
    stepped(w, cy, SMALL_ROWS, c.green),
    `<rect x="${w / 4 - 0.5}" y="${cy - 0.5}" width="1" height="1" fill="${c.gold}"/>`,
    `<rect x="${(w * 3) / 4 - 0.5}" y="${cy - 0.5}" width="1" height="1" fill="${c.gold}"/>`,
  ].join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" shape-rendering="crispEdges">${body}</svg>`;
}

/** The tile as a CSS url() value. */
export function tibebUrl(ground: boolean): string {
  return `url("data:image/svg+xml,${encodeURIComponent(tibebTile(ground))}")`;
}

/** Width over height of one tile (CSS background-size keeps it). */
export const TIBEB_ASPECT = TILE.w / TILE.h;
