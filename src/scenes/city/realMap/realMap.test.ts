import { describe, expect, it } from 'vitest';
import { mappedBranches } from '@/content/branches';
import { CITY_HANDOVER } from '@/story/timeline';
import { REAL_MAP } from './config';
import { boundsOf, flightCamera, overviewBearing, mapOpacity, type MapCamera } from './flight';
import { realMapStyle } from './style';

const start = mappedBranches[0]!.coordinates;
const overview = { lng: 38.85, lat: 9.015, zoom: 13.2, bearing: 93 };
const cam = (): MapCamera => ({ lng: 0, lat: 0, zoom: 0, pitch: 0, bearing: 0 });

describe('real map', () => {
  it('maps every showroom Maika sent', () => {
    expect(mappedBranches.map((b) => b.slug)).toEqual(['showroom', 'showroom-2', 'ayat']);
    const [[w, s], [e, n]] = boundsOf(mappedBranches.map((b) => b.coordinates));
    expect(w).toBeCloseTo(38.8169329, 6);
    expect(e).toBeCloseTo(38.8774462, 6);
    expect(s).toBeCloseTo(9.010686, 6);
    expect(n).toBeCloseTo(9.0192091, 6);
    // All inside the area the visitor may roam.
    const [[bw, bs], [be, bn]] = REAL_MAP.bounds;
    expect(w > bw && e < be && s > bs && n < bn).toBe(true);
  });

  it('fades in under the ceiling white-out and covers the canvas by its end', () => {
    expect(mapOpacity(CITY_HANDOVER.high.start)).toBe(0);
    expect(mapOpacity(CITY_HANDOVER.high.end)).toBe(1);
    expect(mapOpacity(0.5)).toBe(0);
    expect(mapOpacity(1)).toBe(1);
  });

  it('flies from straight above the main showroom to the tilted overview', () => {
    const a = flightCamera(0, start, overview, cam());
    expect(a.lng).toBeCloseTo(start.lng, 9);
    expect(a.lat).toBeCloseTo(start.lat, 9);
    expect(a.pitch).toBe(0);
    expect(a.zoom).toBe(REAL_MAP.stops[0].zoom);
    const z = flightCamera(1, start, overview, cam());
    expect(z.lng).toBeCloseTo(overview.lng, 9);
    expect(z.zoom).toBeCloseTo(overview.zoom, 9);
    expect(z.bearing).toBeCloseTo(overview.bearing, 9);
    expect(z.pitch).toBe(REAL_MAP.stops.at(-1)!.pitch);
  });

  it('never snaps: zoom falls and pitch rises steadily through the flight', () => {
    const { start: s0, end: s1 } = REAL_MAP.timing.flight;
    let prev = flightCamera(s0, start, overview, cam());
    for (let i = 1; i <= 200; i++) {
      const c = flightCamera(s0 + ((s1 - s0) * i) / 200, start, overview, cam());
      expect(c.zoom).toBeLessThanOrEqual(prev.zoom + 1e-9);
      expect(c.pitch).toBeGreaterThanOrEqual(prev.pitch - 1e-9);
      // No step bigger than a smooth scroll frame would give.
      expect(Math.abs(c.zoom - prev.zoom)).toBeLessThan(0.12);
      prev = c;
    }
  });

  it('turns the overview so the showrooms run along the long side of the screen', () => {
    const pts = mappedBranches.map((b) => b.coordinates);
    const prefer = REAL_MAP.stops[0].bearing as number;
    // Maika's showrooms lie roughly west to east: north stays up on wide screens…
    const wide = overviewBearing(pts, false, prefer);
    expect(Math.abs(wide)).toBeLessThan(15);
    // …and on a phone the line runs bottom to top, away from the main showroom (Ayat, east, up).
    const tall = overviewBearing(pts, true, prefer);
    expect(Math.abs(tall - 90)).toBeLessThan(15);
    // A due-north line on a phone needs no turn at all.
    const ns = [
      { lat: 9, lng: 38.8 },
      { lat: 9.05, lng: 38.8 },
    ];
    expect(overviewBearing(ns, true, 0)).toBeCloseTo(0, 6);
    expect(overviewBearing(ns.slice(0, 1), true, -18)).toBe(-18);
  });

  it('hands the map to the visitor only once the overview is reached', () => {
    const { interactiveFrom, flight } = REAL_MAP.timing;
    const before = flightCamera(interactiveFrom, start, overview, cam());
    const end = flightCamera(flight.end, start, overview, cam());
    expect(Math.abs(before.zoom - end.zoom)).toBeLessThan(0.1);
    expect(interactiveFrom).toBeLessThan(1);
  });

  it('draws real map layers from the OpenMapTiles schema, with and without 3D buildings', () => {
    const high = realMapStyle(true);
    const low = realMapStyle(false);
    const ids = (s: ReturnType<typeof realMapStyle>) => s.layers.map((l) => l.id);
    for (const id of ['water', 'road-major', 'place-suburb', 'road-name'])
      expect(ids(high)).toContain(id);
    expect(ids(high)).toContain('building-3d');
    expect(ids(low)).toContain('building-flat');
    expect(ids(low)).not.toContain('building-3d');
    expect(JSON.stringify(high.sources)).toContain('tiles.openfreemap.org');
    // No key or token anywhere in the style.
    expect(JSON.stringify(high)).not.toMatch(/key=|token=/i);
  });
});
