import { mappedBranches } from '@/content/branches';
import { stagingRooms } from '@/content/staging';
import { describe, expect, it } from 'vitest';
import { CAMERA_KEYFRAMES, PORTRAIT_FIT } from '@/story/timeline';
import { storyKeyframes } from '@/story/cameraPathStore';
import { CITY } from './config';
import {
  buildCity,
  CEILING_Y,
  cityKeyframes,
  CITY_OVERVIEW_ASPECT,
  CITY_PLAN,
  framesMarkers,
  GROUND_Y,
} from './frame';
import {
  directionsUrl,
  fromLocalMetres,
  haversine,
  toLocalMetres,
  toMap,
  type LatLng,
  type MapFrame,
} from './project';

const frame: MapFrame = {
  origin: { lat: 9.0108, lng: 38.7613 },
  anchor: [10, -20],
  scale: 1 / 200,
};
const metres = (a: [number, number], b: [number, number]) =>
  Math.hypot(a[0] - b[0], a[1] - b[1]) / frame.scale;

describe('lat/lng to map', () => {
  it('lands the origin on the anchor', () => {
    expect(toMap(frame.origin, frame)).toEqual([10, -20]);
  });

  // Sample points: the four staging rooms and two well-known Addis Ababa landmarks (Meskel Square,
  // Addis Ababa Bole International Airport), all within ~12 km of the origin.
  const samples: [string, LatLng][] = [
    ...stagingRooms.map((b) => [b.slug, b.coordinates] as [string, LatLng]),
    ['Meskel Square', { lat: 9.0107, lng: 38.7612 }],
    ['Bole airport', { lat: 8.9779, lng: 38.7993 }],
  ];

  it.each(samples)('%s: map distance from the origin matches the great-circle distance', (_, p) => {
    const d = haversine(frame.origin, p);
    const m = metres(toMap(p, frame), frame.anchor as [number, number]);
    // Under 0.1 % (or 1 m) error across the city.
    expect(Math.abs(m - d)).toBeLessThan(Math.max(1, d * 0.001));
  });

  it('keeps distances between every pair of stagingRooms (under 0.1 %)', () => {
    for (const a of stagingRooms)
      for (const b of stagingRooms) {
        if (a === b) continue;
        const d = haversine(a.coordinates, b.coordinates);
        const m = metres(toMap(a.coordinates, frame), toMap(b.coordinates, frame));
        expect(Math.abs(m - d) / d).toBeLessThan(0.001);
      }
  });

  it('puts north at -z and east at +x', () => {
    const north = toMap({ lat: frame.origin.lat + 0.01, lng: frame.origin.lng }, frame);
    const east = toMap({ lat: frame.origin.lat, lng: frame.origin.lng + 0.01 }, frame);
    expect(north[1]).toBeLessThan(-20);
    expect(north[0]).toBeCloseTo(10, 9);
    expect(east[0]).toBeGreaterThan(10);
    expect(east[1]).toBeCloseTo(-20, 9);
  });

  it('round-trips through local metres', () => {
    const p = { lat: 9.036, lng: 38.751 };
    const m = toLocalMetres(p, frame.origin);
    const back = fromLocalMetres(m.east, m.north, frame.origin);
    expect(back.lat).toBeCloseTo(p.lat, 10);
    expect(back.lng).toBeCloseTo(p.lng, 10);
  });

  it('builds a Google Maps directions link to the exact point', () => {
    const url = new URL(directionsUrl({ lat: 8.996, lng: 38.787 }));
    expect(url.origin + url.pathname).toBe('https://www.google.com/maps/dir/');
    expect(url.searchParams.get('api')).toBe('1');
    expect(url.searchParams.get('destination')).toBe('8.996000,38.787000');
  });
});

describe('city plan and rise', () => {
  it('puts the last room exactly over its own staging point, and marks only mapped showrooms', () => {
    const plan = buildCity();
    const i = stagingRooms.findIndex((r) => r.slug === plan.room.set.slug);
    const own = plan.framing[i]!;
    expect(own[0]).toBeCloseTo(plan.frame.anchor[0], 9);
    expect(own[2]).toBeCloseTo(plan.frame.anchor[1], 9);
    expect(plan.framing).toHaveLength(stagingRooms.length);
    expect(plan.markers).toHaveLength(mappedBranches.length);
  });

  it('crosses the ceiling during the white-out', () => {
    const keys = cityKeyframes();
    const before = keys.find((k) => k.at === CITY.rise.start)!;
    const cross = keys.find((k) => k.at === CITY.rise.cross)!;
    const after = keys.find((k) => k.at === CITY.rise.above.at)!;
    expect(before.position[1]).toBeLessThan(CEILING_Y);
    expect(cross.position[1]).toBeCloseTo(CEILING_Y, 6);
    expect(after.position[1]).toBeGreaterThan(CEILING_Y);
  });

  it('only rises, and ends with every branch in frame', () => {
    const keys = cityKeyframes();
    for (let i = 1; i < keys.length; i++) {
      expect(keys[i]!.at).toBeGreaterThan(keys[i - 1]!.at);
      expect(keys[i]!.position[1]).toBeGreaterThan(keys[i - 1]!.position[1]);
    }
    const end = keys.at(-1)!;
    expect(end.at).toBe(1);
    // Every marker inside the closing view, at the design aspect and on a wide screen.
    for (const aspect of [CITY_OVERVIEW_ASPECT, PORTRAIT_FIT.wideAspect, 16 / 9])
      expect(
        framesMarkers(CITY_PLAN, end.position, end.fov, aspect, CITY.rise.overview.margin),
      ).toBe(true);
    // ...and not from much nearer: the fit is tight, the stagingRooms fill the frame.
    const near: [number, number, number] = [
      end.lookAt[0] + (end.position[0] - end.lookAt[0]) * 0.8,
      end.lookAt[1] + (end.position[1] - end.lookAt[1]) * 0.8,
      end.lookAt[2] + (end.position[2] - end.lookAt[2]) * 0.8,
    ];
    expect(
      framesMarkers(
        CITY_PLAN,
        near,
        end.fov,
        PORTRAIT_FIT.wideAspect,
        CITY.rise.overview.margin,
        CITY.rise.overview.bottomClear,
      ),
    ).toBe(false);
    expect(end.lookAt[1]).toBe(GROUND_Y);
  });

  it('knows the narrowest screen the overview fits, and it is narrower than a wide screen', () => {
    const end = cityKeyframes().at(-1)!;
    const o = CITY.rise.overview;
    expect(CITY_OVERVIEW_ASPECT).toBeLessThanOrEqual(PORTRAIT_FIT.wideAspect);
    expect(
      framesMarkers(
        CITY_PLAN,
        end.position,
        end.fov,
        CITY_OVERVIEW_ASPECT * 0.97,
        o.margin,
        o.bottomClear,
      ),
    ).toBe(false);
  });

  it('joins the story path after the walk, with no placeholder city keys left', () => {
    expect(CAMERA_KEYFRAMES.some((k) => k.chapter === 'city')).toBe(false);
    const keys = storyKeyframes();
    const city = keys.filter((k) => k.chapter === 'city');
    expect(city.length).toBe(cityKeyframes().length);
    const lastShowroom = keys.filter((k) => k.chapter === 'showroom').at(-1)!;
    expect(lastShowroom.at).toBeLessThan(CITY.rise.start);
  });
});
