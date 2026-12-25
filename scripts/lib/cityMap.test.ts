import { describe, expect, it } from 'vitest';
import {
  areaMesh,
  buildingHeight,
  buildingMesh,
  distanceToLine,
  featherEdges,
  lightPositions,
  mapSvg,
  overpassQuery,
  parseOverpass,
  ribbonMesh,
  signedArea,
  simplify,
  standinCity,
  type MapBounds,
  type MeshArrays,
} from './cityMap';

const bounds: MapBounds = { minX: -1500, maxX: 1500, minY: -1200, maxY: 1200 };

/** Every triangle's winding agrees with its vertex normals (no face drawn inside out). */
function facesAgree(m: MeshArrays): boolean {
  const p = m.positions;
  const n = m.normals;
  for (let t = 0; t < m.indices.length; t += 3) {
    const [a, b, c] = [m.indices[t]! * 3, m.indices[t + 1]! * 3, m.indices[t + 2]! * 3];
    const ux = p[b]! - p[a]!;
    const uy = p[b + 1]! - p[a + 1]!;
    const uz = p[b + 2]! - p[a + 2]!;
    const vx = p[c]! - p[a]!;
    const vy = p[c + 1]! - p[a + 1]!;
    const vz = p[c + 2]! - p[a + 2]!;
    const cx = uy * vz - uz * vy;
    const cy = uz * vx - ux * vz;
    const cz = ux * vy - uy * vx;
    if (cx * n[a]! + cy * n[a + 1]! + cz * n[a + 2]! <= 0) return false;
  }
  return true;
}

describe('stand-in city', () => {
  const city = standinCity(bounds, [0, 0]);

  it('is deterministic', () => {
    expect(standinCity(bounds, [0, 0])).toEqual(city);
  });

  it('has buildings, main and minor roads, a river and parks, all inside the bounds', () => {
    expect(city.source).toBe('standin');
    expect(city.buildings.length).toBeGreaterThan(200);
    expect(city.roads.some((r) => r.main)).toBe(true);
    expect(city.roads.some((r) => !r.main)).toBe(true);
    expect(city.waterways).toHaveLength(1);
    expect(city.parks.length).toBeGreaterThan(0);
    for (const b of city.buildings)
      for (const [x, y] of b.ring) {
        expect(x).toBeGreaterThan(bounds.minX - 100);
        expect(x).toBeLessThan(bounds.maxX + 100);
        expect(y).toBeGreaterThan(bounds.minY - 100);
        expect(y).toBeLessThan(bounds.maxY + 100);
      }
  });

  it('keeps buildings off the main roads', () => {
    const mains = city.roads.filter((r) => r.main);
    for (const b of city.buildings)
      for (const p of b.ring)
        for (const m of mains)
          expect(distanceToLine(p, m.line)).toBeGreaterThan(m.width / 2 - 0.01);
  });
});

describe('edge feathering', () => {
  it('thins buildings near the edges and keeps the centre', () => {
    const city = standinCity(bounds, [0, 0]);
    const out = featherEdges(city, 600, 100);
    const near = (bs: typeof city.buildings, inner: boolean) =>
      bs.filter((b) => {
        const [x, y] = b.ring[0]!;
        const edge = Math.min(x - bounds.minX, bounds.maxX - x, y - bounds.minY, bounds.maxY - y);
        return inner ? edge > 800 : edge < 150;
      }).length;
    expect(near(out.buildings, true)).toBe(near(city.buildings, true));
    expect(near(out.buildings, false)).toBeLessThan(near(city.buildings, false) * 0.2);
    expect(featherEdges(city, 600, 100)).toEqual(out);
    // Minor streets stop short of the edge; main roads still reach it.
    const edgeOf = ([x, y]: [number, number]) =>
      Math.min(x - bounds.minX, bounds.maxX - x, y - bounds.minY, bounds.maxY - y);
    for (const r of out.roads.filter((r) => !r.main))
      for (const p of r.line) expect(edgeOf(p)).toBeGreaterThan(0);
    expect(out.roads.filter((r) => r.main)).toEqual(city.roads.filter((r) => r.main));
  });
});

describe('OpenStreetMap parsing', () => {
  const project = (lat: number, lng: number): [number, number] => [lng * 1e5, lat * 1e5];
  const square = (lat: number, lng: number, d = 0.0002) => [
    { lat, lon: lng },
    { lat, lon: lng + d },
    { lat: lat + d, lon: lng + d },
    { lat: lat + d, lon: lng },
    { lat, lon: lng },
  ];
  const options = {
    bounds,
    project,
    defaultHeight: 9,
    levelHeight: 3.2,
    maxBuildings: 2,
    tolerance: 0.5,
  };

  it('sorts ways into buildings, roads, water, waterways and parks', () => {
    const data = parseOverpass(
      [
        { type: 'way', tags: { building: 'yes', 'building:levels': '5' }, geometry: square(0, 0) },
        { type: 'way', tags: { building: 'yes', height: '30' }, geometry: square(0.01, 0, 0.001) },
        { type: 'way', tags: { building: 'yes' }, geometry: square(0.02, 0, 0.0001) },
        { type: 'way', tags: { highway: 'primary' }, geometry: square(0, 0.01).slice(0, 3) },
        { type: 'way', tags: { highway: 'footway' }, geometry: square(0, 0.02).slice(0, 3) },
        { type: 'way', tags: { natural: 'water' }, geometry: square(0, 0.03) },
        { type: 'way', tags: { waterway: 'river' }, geometry: square(0, 0.04).slice(0, 3) },
        { type: 'way', tags: { leisure: 'park' }, geometry: square(0, 0.05) },
        { type: 'node', tags: { amenity: 'cafe' } },
      ],
      options,
    );
    expect(data.source).toBe('osm');
    // Capped to the two largest footprints.
    expect(data.buildings.map((b) => b.height)).toEqual([30, 16]);
    expect(data.roads).toEqual([expect.objectContaining({ width: 22, main: true })]);
    expect(data.water).toHaveLength(1);
    expect(data.waterways).toHaveLength(1);
    expect(data.parks).toHaveLength(1);
  });

  it('reads heights from height, then levels, then the default', () => {
    const d = { defaultHeight: 9, levelHeight: 3 };
    expect(buildingHeight({ height: '12.5' }, d)).toBe(12.5);
    expect(buildingHeight({ 'building:levels': '4' }, d)).toBe(12);
    expect(buildingHeight({ height: 'tall' }, d)).toBe(9);
  });

  it('asks Overpass for exactly the layers it uses, inside the bbox', () => {
    const q = overpassQuery({ south: 8.9, west: 38.7, north: 9.1, east: 38.8 });
    expect(q).toContain('[bbox:8.90000,38.70000,9.10000,38.80000]');
    for (const key of ['building', 'highway', 'waterway', 'natural"="water', 'leisure'])
      expect(q).toContain(key);
    expect(q).toContain('out geom');
  });
});

describe('meshes', () => {
  const square: [number, number][] = [
    [0, 0],
    [10, 0],
    [10, 10],
    [0, 10],
  ];

  it('extrudes buildings with outward walls and an upward roof', () => {
    // Either winding of the footprint gives the same, correctly facing box.
    for (const ring of [square, [...square].reverse()]) {
      const m = buildingMesh([{ ring, height: 12 }]);
      expect(m.indices.length / 3).toBe(4 * 2 + 2);
      expect(facesAgree(m)).toBe(true);
      expect(Math.max(...m.positions.filter((_, i) => i % 3 === 1))).toBe(12);
      // glTF z is -north.
      expect(Math.min(...m.positions.filter((_, i) => i % 3 === 2))).toBe(-10);
    }
  });

  it('builds road ribbons and flat areas that face up', () => {
    const road = ribbonMesh(
      [
        {
          line: [
            [0, 0],
            [50, 0],
            [80, 40],
          ],
          width: 8,
        },
      ],
      2,
    );
    expect(road.indices.length / 3).toBe(4);
    expect(facesAgree(road)).toBe(true);
    const area = areaMesh([{ ring: [...square].reverse() }], 1);
    expect(facesAgree(area)).toBe(true);
  });

  it('spaces street lights along main roads only', () => {
    const lights = lightPositions(
      [
        {
          line: [
            [0, 0],
            [1000, 0],
          ],
          width: 20,
          main: true,
        },
        {
          line: [
            [0, 50],
            [1000, 50],
          ],
          width: 8,
          main: false,
        },
      ],
      100,
      6,
    );
    expect(lights.length / 3).toBe(10);
    for (let i = 1; i < lights.length; i += 3) expect(lights[i]).toBe(6);
  });

  it('simplifies lines and measures winding', () => {
    expect(
      simplify(
        [
          [0, 0],
          [5, 0.01],
          [10, 0],
        ],
        0.1,
      ),
    ).toEqual([
      [0, 0],
      [10, 0],
    ]);
    expect(signedArea(square)).toBe(100);
    expect(signedArea([...square].reverse())).toBe(-100);
  });

  it('draws the low tier map as SVG, north up', () => {
    const { svg, width, height } = mapSvg(
      standinCity(bounds, [0, 0]),
      {
        ground: '#000',
        building: '#111',
        shadow: '#222',
        road: '#333',
        mainRoad: '#444',
        water: '#555',
        park: '#666',
        light: '#777',
      },
      600,
    );
    expect(width).toBe(600);
    expect(height).toBe(480);
    expect(svg.startsWith('<svg')).toBe(true);
    expect(svg).toContain('fill="#111"');
  });
});
