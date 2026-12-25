/**
 * City map data for scripts/generate-map.ts, pure and unit-tested (cityMap.test.ts).
 *
 * Everything is in local metres about one origin (east = +x, north = +y in 2D). The mesh builders
 * turn that into glTF space (x = east, y = up, z = -north), still in metres: the scene scales and
 * places the model (src/scenes/city/frame.ts), so the generator never needs the scene's numbers.
 *
 * Two sources share one pipeline:
 * - `parseOverpass`: real OpenStreetMap data, cached in assets-src/city/overpass.json.
 * - `standinCity`: a deterministic, clearly synthetic city (a seeded grid, ring road, river and
 *   parks) used until the OSM download is approved. It is labelled as a stand-in in the UI.
 */
import { ShapeUtils, Vector2 } from 'three';

export type P2 = [number, number];
export type MapSource = 'osm' | 'standin';

export interface MapBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export interface MapData {
  source: MapSource;
  bounds: MapBounds;
  /** Footprints (outer ring, no repeated last point) and heights (m). */
  buildings: { ring: P2[]; height: number }[];
  /** Road centre lines; `main` roads are wider, lighter and carry the street lights. */
  roads: { line: P2[]; width: number; main: boolean }[];
  /** Water as areas, and rivers / streams as lines with a width. */
  water: { ring: P2[] }[];
  waterways: { line: P2[]; width: number }[];
  parks: { ring: P2[] }[];
}

/** Heights (m) of the flat layers above the ground plane, so they never z-fight. Exaggerated in
 *  the scene with the buildings, still invisible from the heights the camera flies at. */
export const LAYER_Y = { park: 1, water: 1.5, road: 2, mainRoad: 2.5 } as const;

// ---------------------------------------------------------------------------------------------
// Small geometry helpers

/** Seeded PRNG (mulberry32): same seed, same city. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Signed area (m^2), positive when counter-clockwise (east = x, north = y). */
export function signedArea(ring: readonly P2[]): number {
  let s = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]!;
    const b = ring[(i + 1) % ring.length]!;
    s += a[0] * b[1] - b[0] * a[1];
  }
  return s / 2;
}

/** Distance from a point to a polyline (m). */
export function distanceToLine(p: P2, line: readonly P2[]): number {
  let best = Infinity;
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i]!;
    const b = line[i + 1]!;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const l2 = dx * dx + dy * dy;
    const t = l2 > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
    best = Math.min(best, Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy)));
  }
  return best;
}

export function pointInRing(p: P2, ring: readonly P2[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i]!;
    const b = ring[j]!;
    if (
      a[1] > p[1] !== b[1] > p[1] &&
      p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]
    )
      inside = !inside;
  }
  return inside;
}

/** Douglas-Peucker simplification (m tolerance), keeping at least the end points. */
export function simplify(line: readonly P2[], tolerance: number): P2[] {
  if (line.length <= 2) return [...line];
  let index = 0;
  let max = 0;
  const end = line.length - 1;
  for (let i = 1; i < end; i++) {
    const d = distanceToLine(line[i]!, [line[0]!, line[end]!]);
    if (d > max) {
      max = d;
      index = i;
    }
  }
  if (max <= tolerance) return [line[0]!, line[end]!];
  const left = simplify(line.slice(0, index + 1), tolerance);
  return [...left.slice(0, -1), ...simplify(line.slice(index), tolerance)];
}

function circle(c: P2, r: number, segments: number): P2[] {
  return Array.from({ length: segments }, (_, i) => {
    const a = (i / segments) * Math.PI * 2;
    return [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r] as P2;
  });
}

function inBounds(p: P2, b: MapBounds): boolean {
  return p[0] >= b.minX && p[0] <= b.maxX && p[1] >= b.minY && p[1] <= b.maxY;
}

// ---------------------------------------------------------------------------------------------
// Stand-in city

/** Every number of the synthetic stand-in city (m unless noted). */
export const STANDIN = {
  seed: 20261224,
  /** Minor street grid: spacing, rotation (rad) and street width. */
  block: 150,
  gridAngle: 0.21,
  streetWidth: 9,
  /** Main roads: width, the ring road (fraction of the smaller half extent), radial avenues. */
  mainWidth: 22,
  ring: 0.42,
  radials: 7,
  wobble: 90,
  /** River across the map: width, how far it meanders, its wavelength. */
  riverWidth: 34,
  riverAmp: 420,
  riverWave: 2600,
  /** Parks: how many and their radius range. */
  parks: 14,
  parkRadius: [110, 320] as const,
  /** Lots per block side, the lot inset from the street, and how likely a lot is built on at the
   *  centre and at the map's edge. */
  lots: 2,
  setback: 7,
  density: [0.95, 0.5] as const,
  /** Levels: most buildings are low, a few rise near the centre. */
  levelHeight: 3.2,
  levels: [1, 4] as const,
  towerChance: 0.05,
  towerLevels: [8, 22] as const,
} as const;

/**
 * A plausible but plainly synthetic city filling `bounds`, centred on `centre` (both m). The same
 * inputs always give the same city.
 */
export function standinCity(bounds: MapBounds, centre: P2, s = STANDIN): MapData {
  const rand = rng(s.seed);
  const range = (r: readonly [number, number]) => r[0] + rand() * (r[1] - r[0]);
  const halfMin = Math.min(bounds.maxX - bounds.minX, bounds.maxY - bounds.minY) / 2;
  const reach = Math.hypot(bounds.maxX - bounds.minX, bounds.maxY - bounds.minY);

  // Main roads: a wobbly ring road and radial avenues out to the edges.
  const roads: MapData['roads'] = [];
  const ringR = halfMin * s.ring;
  const ringLine: P2[] = [];
  for (let i = 0; i <= 96; i++) {
    const a = (i / 96) * Math.PI * 2;
    const r = ringR + Math.sin(a * 3 + 1.3) * s.wobble;
    ringLine.push([centre[0] + Math.cos(a) * r, centre[1] + Math.sin(a) * r * 0.85]);
  }
  roads.push({ line: ringLine, width: s.mainWidth, main: true });
  for (let k = 0; k < s.radials; k++) {
    const a0 = (k / s.radials) * Math.PI * 2 + rand() * 0.4;
    const line: P2[] = [];
    for (let d = 0; d <= reach; d += 200) {
      const a = a0 + Math.sin(d / 1400 + k) * 0.06;
      const p: P2 = [centre[0] + Math.cos(a) * d, centre[1] + Math.sin(a) * d];
      line.push(p);
      if (!inBounds(p, bounds)) break;
    }
    roads.push({ line, width: s.mainWidth * 0.85, main: true });
  }

  // Minor street grid, rotated, clipped to the bounds.
  const cos = Math.cos(s.gridAngle);
  const sin = Math.sin(s.gridAngle);
  const toWorld = (u: number, v: number): P2 => [
    centre[0] + u * cos - v * sin,
    centre[1] + u * sin + v * cos,
  ];
  const n = Math.ceil(reach / 2 / s.block);
  for (let i = -n; i <= n; i++) {
    for (const axis of [0, 1]) {
      const line: P2[] = [];
      for (let j = -n; j <= n; j++) {
        const p =
          axis === 0 ? toWorld(i * s.block, j * s.block) : toWorld(j * s.block, i * s.block);
        if (inBounds(p, bounds)) line.push(p);
      }
      if (line.length >= 2) roads.push({ line, width: s.streetWidth, main: false });
    }
  }

  // A river meandering west to east, south of the centre.
  const river: P2[] = [];
  const riverY = centre[1] - halfMin * 0.35;
  for (let x = bounds.minX; x <= bounds.maxX + 100; x += 100) {
    river.push([
      x,
      riverY + Math.sin((x / s.riverWave) * Math.PI * 2) * s.riverAmp + Math.sin(x / 700) * 60,
    ]);
  }
  const waterways = [{ line: river, width: s.riverWidth }];

  // Parks: round green spaces, kept clear of the centre crossing.
  const parks: MapData['parks'] = [];
  for (let k = 0; k < s.parks; k++) {
    const c: P2 = [
      bounds.minX + rand() * (bounds.maxX - bounds.minX),
      bounds.minY + rand() * (bounds.maxY - bounds.minY),
    ];
    parks.push({ ring: circle(c, range(s.parkRadius), 20) });
  }

  // Buildings: lots inside each grid block, skipping roads, the river and the parks.
  const mains = roads.filter((r) => r.main);
  const buildings: MapData['buildings'] = [];
  const lot = (s.block - s.streetWidth) / s.lots;
  for (let i = -n; i < n; i++) {
    for (let j = -n; j < n; j++) {
      for (let a = 0; a < s.lots; a++) {
        for (let b = 0; b < s.lots; b++) {
          const u0 = i * s.block + s.streetWidth / 2 + a * lot;
          const v0 = j * s.block + s.streetWidth / 2 + b * lot;
          const mid = toWorld(u0 + lot / 2, v0 + lot / 2);
          if (!inBounds(mid, bounds)) continue;
          const r = Math.hypot(mid[0] - centre[0], mid[1] - centre[1]) / (reach / 2);
          const density = s.density[0] + (s.density[1] - s.density[0]) * Math.min(1, r);
          if (rand() > density) continue;
          const w = (lot - s.setback * 2) * (0.55 + rand() * 0.45);
          const d = (lot - s.setback * 2) * (0.55 + rand() * 0.45);
          const cu = u0 + lot / 2 + (rand() - 0.5) * (lot - s.setback * 2 - w);
          const cv = v0 + lot / 2 + (rand() - 0.5) * (lot - s.setback * 2 - d);
          const ring: P2[] = [
            toWorld(cu - w / 2, cv - d / 2),
            toWorld(cu + w / 2, cv - d / 2),
            toWorld(cu + w / 2, cv + d / 2),
            toWorld(cu - w / 2, cv + d / 2),
          ];
          const at = toWorld(cu, cv);
          const clear = Math.hypot(w, d) / 2;
          if (mains.some((m) => distanceToLine(at, m.line) < m.width / 2 + clear)) continue;
          if (distanceToLine(at, river) < s.riverWidth / 2 + clear + 10) continue;
          if (parks.some((p) => pointInRing(at, p.ring))) continue;
          const tower = rand() < s.towerChance * (1 - Math.min(1, r * 1.5));
          const levels = Math.round(range(tower ? s.towerLevels : s.levels));
          buildings.push({ ring, height: levels * s.levelHeight });
        }
      }
    }
  }

  return { source: 'standin', bounds, buildings, roads, water: [], waterways, parks };
}

/**
 * Thins buildings out toward the map's edges (deterministically, with a wobble), so the model
 * dissolves into the dusk instead of ending in a straight cut. `feather` is the width (m) of the
 * fade band; `wobble` (m) bends its inner edge so it never reads as a rectangle.
 */
export function featherEdges(data: MapData, feather: number, wobble: number, seed = 11): MapData {
  const b = data.bounds;
  const rand = rng(seed);
  /** 0 at the map's edge, 1 inside the fade band (smoothstep), with the band's edge bent. */
  const inside = (p: P2) => {
    const edge = Math.min(p[0] - b.minX, b.maxX - p[0], p[1] - b.minY, b.maxY - p[1]);
    const bend = (Math.sin(p[0] / 900 + 1.7) + Math.sin(p[1] / 700 + 0.4)) * 0.5 * wobble;
    const t = Math.max(0, Math.min(1, (edge - bend) / feather));
    return t * t * (3 - 2 * t);
  };
  const buildings = data.buildings.filter((bd) => {
    const n = bd.ring.length;
    const c = bd.ring.reduce<P2>((s, p) => [s[0] + p[0] / n, s[1] + p[1] / n], [0, 0]);
    return rand() < inside(c);
  });
  // Minor streets stop where the buildings thin out (split into the runs that stay inside);
  // main roads run on into the fog.
  const roads: MapData['roads'] = [];
  for (const r of data.roads) {
    if (r.main) {
      roads.push(r);
      continue;
    }
    let run: P2[] = [];
    for (const p of densify(r.line, feather / 8)) {
      if (inside(p) > MINOR_ROAD_KEEP) run.push(p);
      else {
        if (run.length >= 2) roads.push({ ...r, line: run });
        run = [];
      }
    }
    if (run.length >= 2) roads.push({ ...r, line: run });
  }
  const centre = (ring: P2[]): P2 =>
    ring.reduce<P2>((s, p) => [s[0] + p[0] / ring.length, s[1] + p[1] / ring.length], [0, 0]);
  const parks = data.parks.filter((p) => inside(centre(p.ring)) > MINOR_ROAD_KEEP);
  return { ...data, buildings, roads, parks };
}

/** Minor streets and parks are kept where the feather weight is above this. */
const MINOR_ROAD_KEEP = 0.5;

/** Adds points so no segment is longer than `step` (m). */
function densify(line: readonly P2[], step: number): P2[] {
  const out: P2[] = [];
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i]!;
    const c = line[i + 1]!;
    const n = Math.max(1, Math.ceil(Math.hypot(c[0] - a[0], c[1] - a[1]) / step));
    for (let k = 0; k < n; k++)
      out.push([a[0] + ((c[0] - a[0]) * k) / n, a[1] + ((c[1] - a[1]) * k) / n]);
  }
  if (line.length) out.push(line.at(-1)!);
  return out;
}

// ---------------------------------------------------------------------------------------------
// OpenStreetMap (Overpass JSON with `out geom`)

export interface OverpassElement {
  type: string;
  tags?: Record<string, string>;
  geometry?: { lat: number; lon: number }[];
}

/** Road widths (m) by OSM highway class; `main` classes carry the street lights. */
export const ROAD_CLASSES: Record<string, { width: number; main: boolean }> = {
  motorway: { width: 26, main: true },
  trunk: { width: 24, main: true },
  primary: { width: 22, main: true },
  secondary: { width: 16, main: true },
  tertiary: { width: 12, main: false },
  motorway_link: { width: 10, main: false },
  trunk_link: { width: 10, main: false },
  primary_link: { width: 10, main: false },
  secondary_link: { width: 9, main: false },
  residential: { width: 7, main: false },
  unclassified: { width: 7, main: false },
};
const WATERWAY_WIDTH: Record<string, number> = { river: 24, stream: 8 };
const PARK_TAGS = [
  ['leisure', 'park'],
  ['leisure', 'garden'],
  ['landuse', 'grass'],
  ['landuse', 'recreation_ground'],
  ['landuse', 'forest'],
] as const;

/** The Overpass QL query for a bbox (south, west, north, east). */
export function overpassQuery(b: { south: number; west: number; north: number; east: number }) {
  const bbox = [b.south, b.west, b.north, b.east].map((v) => v.toFixed(5)).join(',');
  const roads = Object.keys(ROAD_CLASSES).join('|');
  return [
    `[out:json][timeout:240][bbox:${bbox}];`,
    '(',
    '  way["building"];',
    `  way["highway"~"^(${roads})$"];`,
    '  way["natural"="water"];',
    '  way["landuse"="reservoir"];',
    '  way["waterway"~"^(river|stream)$"];',
    '  way["leisure"~"^(park|garden)$"];',
    '  way["landuse"~"^(grass|recreation_ground|forest)$"];',
    ');',
    'out geom qt;',
  ].join('\n');
}

/** Building height (m) from OSM tags: height, else building:levels x levelHeight, else default. */
export function buildingHeight(
  tags: Record<string, string>,
  defaults: { defaultHeight: number; levelHeight: number },
): number {
  const h = Number.parseFloat(tags.height ?? '');
  if (Number.isFinite(h) && h > 0) return h;
  const levels = Number.parseFloat(tags['building:levels'] ?? '');
  if (Number.isFinite(levels) && levels > 0) return levels * defaults.levelHeight;
  return defaults.defaultHeight;
}

export interface OsmOptions {
  bounds: MapBounds;
  project: (lat: number, lng: number) => P2;
  defaultHeight: number;
  levelHeight: number;
  /** Keep at most this many buildings (the largest by footprint) for the frame budget. */
  maxBuildings: number;
  /** Footprints and lines are simplified to this tolerance (m). */
  tolerance: number;
}

export function parseOverpass(elements: readonly OverpassElement[], o: OsmOptions): MapData {
  const data: MapData = {
    source: 'osm',
    bounds: o.bounds,
    buildings: [],
    roads: [],
    water: [],
    waterways: [],
    parks: [],
  };
  for (const e of elements) {
    if (e.type !== 'way' || !e.geometry || e.geometry.length < 2) continue;
    const tags = e.tags ?? {};
    const pts = e.geometry.map((g) => o.project(g.lat, g.lon));
    const first = pts[0]!;
    const last = pts.at(-1)!;
    const closed = pts.length >= 4 && first[0] === last[0] && first[1] === last[1];
    const ring = () => simplify(pts, o.tolerance).slice(0, -1);
    if (tags.building && closed) {
      const r = ring();
      if (r.length >= 3) data.buildings.push({ ring: r, height: buildingHeight(tags, o) });
    } else if (tags.highway && ROAD_CLASSES[tags.highway]) {
      const road = ROAD_CLASSES[tags.highway]!;
      data.roads.push({ line: simplify(pts, o.tolerance), width: road.width, main: road.main });
    } else if (tags.waterway && WATERWAY_WIDTH[tags.waterway]) {
      const width = WATERWAY_WIDTH[tags.waterway]!;
      data.waterways.push({ line: simplify(pts, o.tolerance), width });
    } else if ((tags.natural === 'water' || tags.landuse === 'reservoir') && closed) {
      data.water.push({ ring: ring() });
    } else if (closed && PARK_TAGS.some(([k, v]) => tags[k] === v)) {
      data.parks.push({ ring: ring() });
    }
  }
  if (data.buildings.length > o.maxBuildings) {
    data.buildings.sort((a, b) => Math.abs(signedArea(b.ring)) - Math.abs(signedArea(a.ring)));
    data.buildings.length = o.maxBuildings;
  }
  return data;
}

// ---------------------------------------------------------------------------------------------
// Meshes (glTF space, metres)

export interface MeshArrays {
  positions: Float32Array<ArrayBuffer>;
  normals: Float32Array<ArrayBuffer>;
  colours?: Float32Array<ArrayBuffer>;
  indices: Uint32Array<ArrayBuffer>;
}

class MeshBuilder {
  p: number[] = [];
  n: number[] = [];
  c: number[] = [];
  i: number[] = [];
  vertex(x: number, y: number, north: number, nx: number, ny: number, nz: number, shade?: number) {
    this.p.push(x, y, -north);
    this.n.push(nx, ny, nz);
    if (shade !== undefined) this.c.push(shade, shade, shade);
    return this.p.length / 3 - 1;
  }
  done(): MeshArrays {
    return {
      positions: new Float32Array(this.p),
      normals: new Float32Array(this.n),
      colours: this.c.length ? new Float32Array(this.c) : undefined,
      indices: new Uint32Array(this.i),
    };
  }
}

/** Fills a flat polygon at height y (normal up). */
function flat(m: MeshBuilder, ring: readonly P2[], y: number, shade?: number): void {
  const ccw = signedArea(ring) > 0 ? ring : [...ring].reverse();
  const tris = ShapeUtils.triangulateShape(
    ccw.map((p) => new Vector2(p[0], p[1])),
    [],
  );
  const base = m.p.length / 3;
  for (const p of ccw) m.vertex(p[0], y, p[1], 0, 1, 0, shade);
  // A triangle that is counter-clockwise in (east, north) faces up (+y) in glTF space.
  for (const t of tris) {
    const [a, b, c] = [ccw[t[0]!]!, ccw[t[1]!]!, ccw[t[2]!]!];
    const cross = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (cross >= 0) m.i.push(base + t[0]!, base + t[1]!, base + t[2]!);
    else m.i.push(base + t[0]!, base + t[2]!, base + t[1]!);
  }
}

/**
 * Buildings merged into one mesh: walls with flat outward normals and a flat roof, no floor.
 * Each building gets a slightly different shade (vertex colour) so the model reads as many
 * hand-cut blocks rather than one surface.
 */
export function buildingMesh(buildings: MapData['buildings'], seed = 7): MeshArrays {
  const m = new MeshBuilder();
  const rand = rng(seed);
  for (const b of buildings) {
    const ring = signedArea(b.ring) > 0 ? b.ring : [...b.ring].reverse();
    const shade = 0.86 + rand() * 0.18;
    const h = b.height;
    for (let k = 0; k < ring.length; k++) {
      const a = ring[k]!;
      const c = ring[(k + 1) % ring.length]!;
      const dx = c[0] - a[0];
      const dy = c[1] - a[1];
      const len = Math.hypot(dx, dy);
      if (len < 1e-6) continue;
      // Outward normal of a CCW ring in (east, north) is (dy, -dx); glTF z is -north.
      const nx = dy / len;
      const nz = dx / len;
      const v0 = m.vertex(a[0], 0, a[1], nx, 0, nz, shade);
      const v1 = m.vertex(c[0], 0, c[1], nx, 0, nz, shade);
      const v2 = m.vertex(c[0], h, c[1], nx, 0, nz, shade);
      const v3 = m.vertex(a[0], h, a[1], nx, 0, nz, shade);
      m.i.push(v0, v1, v2, v0, v2, v3);
    }
    flat(m, ring, h, shade);
  }
  return m.done();
}

/** Ribbons along polylines at height y (normal up), with mitred joins (clamped). */
export function ribbonMesh(lines: { line: P2[]; width: number }[], y: number): MeshArrays {
  const m = new MeshBuilder();
  for (const { line, width } of lines) {
    if (line.length < 2) continue;
    const half = width / 2;
    const base = m.p.length / 3;
    for (let k = 0; k < line.length; k++) {
      const prev = line[Math.max(0, k - 1)]!;
      const next = line[Math.min(line.length - 1, k + 1)]!;
      let tx = next[0] - prev[0];
      let ty = next[1] - prev[1];
      const tl = Math.hypot(tx, ty) || 1;
      tx /= tl;
      ty /= tl;
      // Miter length grows at sharp corners: clamp so spikes never shoot out.
      let scale = 1;
      if (k > 0 && k < line.length - 1) {
        const a = line[k]!;
        const ax = a[0] - prev[0];
        const ay = a[1] - prev[1];
        const al = Math.hypot(ax, ay) || 1;
        const dot = (ax / al) * -ty + (ay / al) * tx;
        scale = Math.min(2, 1 / Math.max(0.5, Math.abs(dot)));
      }
      const p = line[k]!;
      m.vertex(p[0] - ty * half * scale, y, p[1] + tx * half * scale, 0, 1, 0);
      m.vertex(p[0] + ty * half * scale, y, p[1] - tx * half * scale, 0, 1, 0);
    }
    for (let k = 0; k < line.length - 1; k++) {
      const l0 = base + k * 2;
      const r0 = l0 + 1;
      const l1 = l0 + 2;
      const r1 = l0 + 3;
      // Counter-clockwise in (east, north), so both face up.
      m.i.push(l0, r0, l1, r0, r1, l1);
    }
  }
  return m.done();
}

export function areaMesh(rings: { ring: P2[] }[], y: number): MeshArrays {
  const m = new MeshBuilder();
  for (const r of rings) if (r.ring.length >= 3) flat(m, r.ring, y);
  return m.done();
}

/** Street-light positions (glTF space, m): along main roads every `spacing`, alternating sides. */
export function lightPositions(
  roads: MapData['roads'],
  spacing: number,
  height: number,
): Float32Array<ArrayBuffer> {
  const out: number[] = [];
  let side = 1;
  for (const r of roads) {
    if (!r.main) continue;
    let carry = spacing / 2;
    for (let k = 0; k < r.line.length - 1; k++) {
      const a = r.line[k]!;
      const b = r.line[k + 1]!;
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 1e-6) continue;
      const nx = -(b[1] - a[1]) / len;
      const ny = (b[0] - a[0]) / len;
      for (let d = carry; d < len; d += spacing) {
        const t = d / len;
        const off = (r.width / 2) * side;
        out.push(
          a[0] + (b[0] - a[0]) * t + nx * off,
          height,
          -(a[1] + (b[1] - a[1]) * t + ny * off),
        );
        side = -side;
      }
      carry = (carry - len) % spacing;
      if (carry < 0) carry += spacing;
    }
  }
  return new Float32Array(out);
}

// ---------------------------------------------------------------------------------------------
// Low tier image

export interface SvgColours {
  ground: string;
  building: string;
  shadow: string;
  road: string;
  mainRoad: string;
  water: string;
  park: string;
  light: string;
}

/** A top-down SVG of the map (north up), `size` px on its longer side. */
export function mapSvg(
  data: MapData,
  colours: SvgColours,
  size: number,
  lights?: { positions: Float32Array; radius: number },
): { svg: string; width: number; height: number } {
  const b = data.bounds;
  const w = b.maxX - b.minX;
  const h = b.maxY - b.minY;
  const k = size / Math.max(w, h);
  const width = Math.round(w * k);
  const height = Math.round(h * k);
  const pt = (p: P2) => `${((p[0] - b.minX) * k).toFixed(1)},${((b.maxY - p[1]) * k).toFixed(1)}`;
  const poly = (ring: P2[]) => ring.map(pt).join(' ');
  const path = (line: P2[]) => `M${line.map(pt).join('L')}`;
  // The model is lit from the west: shadows fall a little east (scaled by height).
  const shadowOffset = (height_: number) => Math.min(6, height_ * 0.04) * k * 10;
  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    `<rect width="100%" height="100%" fill="${colours.ground}"/>`,
    ...data.parks.map((p) => `<polygon points="${poly(p.ring)}" fill="${colours.park}"/>`),
    ...data.water.map((p) => `<polygon points="${poly(p.ring)}" fill="${colours.water}"/>`),
    ...data.waterways.map(
      (r) =>
        `<path d="${path(r.line)}" fill="none" stroke="${colours.water}" stroke-width="${(r.width * k).toFixed(2)}" stroke-linecap="round" stroke-linejoin="round"/>`,
    ),
    ...[false, true].flatMap((main) =>
      data.roads
        .filter((r) => r.main === main)
        .map(
          (r) =>
            `<path d="${path(r.line)}" fill="none" stroke="${main ? colours.mainRoad : colours.road}" stroke-width="${Math.max(0.6, r.width * k).toFixed(2)}" stroke-linecap="round" stroke-linejoin="round"/>`,
        ),
    ),
    ...data.buildings.map((bd) => {
      const o = shadowOffset(bd.height).toFixed(1);
      return `<polygon points="${poly(bd.ring)}" fill="${colours.shadow}" transform="translate(${o},${o})"/>`;
    }),
    ...data.buildings.map(
      (bd) => `<polygon points="${poly(bd.ring)}" fill="${colours.building}"/>`,
    ),
    // Street lights baked in as warm dots (the low tier has no light points).
    ...(lights
      ? Array.from({ length: lights.positions.length / 3 }, (_, i) => {
          const p: P2 = [lights.positions[i * 3]!, -lights.positions[i * 3 + 2]!];
          return `<circle cx="${pt(p).split(',')[0]}" cy="${pt(p).split(',')[1]}" r="${lights.radius}" fill="${colours.light}"/>`;
        })
      : []),
    '</svg>',
  ];
  return { svg: parts.join('\n'), width, height };
}
