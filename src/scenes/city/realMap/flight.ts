/**
 * The real map's scroll-steered flight (pure, unit-tested in realMap.test.ts): where the map
 * camera is at a story progress, from the main showroom seen straight down to the tilted
 * overview of every showroom.
 */
import { rangeProgress, smoothstep } from '@/story/chapters';
import { REAL_MAP } from './config';

export interface MapCamera {
  lng: number;
  lat: number;
  zoom: number;
  pitch: number;
  bearing: number;
}

/** The overview: its centre, bearing and the zoom that fits every showroom on this screen. */
export interface Overview {
  lng: number;
  lat: number;
  zoom: number;
  bearing: number;
}

/** Bounding box [[west, south], [east, north]] of some points, for MapLibre's cameraForBounds. */
export function boundsOf(
  points: readonly { lat: number; lng: number }[],
): [[number, number], [number, number]] {
  const lngs = points.map((p) => p.lng);
  const lats = points.map((p) => p.lat);
  return [
    [Math.min(...lngs), Math.min(...lats)],
    [Math.max(...lngs), Math.max(...lats)],
  ];
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const DEG = Math.PI / 180;

/** Compass heading (degrees, 0 = north, 90 = east) from `a` to `b`, and the squared distance. */
function headingTo(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  // Local flat approximation: a degree of longitude shrinks with the cosine of the latitude.
  const x = (b.lng - a.lng) * Math.cos(((a.lat + b.lat) / 2) * DEG);
  const y = b.lat - a.lat;
  return { heading: Math.atan2(x, y) / DEG, d: x * x + y * y };
}

const wrap = (deg: number) => deg - 360 * Math.round(deg / 360);

/**
 * The overview's bearing (degrees), so the showrooms spread along the screen's long side.
 * - Tall screens: the line from the main showroom (`points[0]`, where the flight starts) to the
 *   showroom furthest from it runs bottom to top, so the camera pulls back from the main
 *   showroom and keeps it (and its neighbours) in the near, larger part of the tilted view.
 * - Wide screens: the line between the two showrooms furthest apart runs across; of the two
 *   bearings that do that, the one nearest `prefer` (the flight's start), so the turn is short.
 */
export function overviewBearing(
  points: readonly { lat: number; lng: number }[],
  portrait: boolean,
  prefer: number,
): number {
  if (portrait) {
    let far = { heading: 0, d: 0 };
    for (let i = 1; i < points.length; i++) {
      const h = headingTo(points[0]!, points[i]!);
      if (h.d > far.d) far = h;
    }
    return far.d === 0 ? prefer : wrap(far.heading);
  }
  let far = { heading: 0, d: 0 };
  for (let i = 0; i < points.length; i++)
    for (let j = i + 1; j < points.length; j++) {
      const h = headingTo(points[i]!, points[j]!);
      if (h.d > far.d) far = h;
    }
  if (far.d === 0) return prefer;
  const target = far.heading - 90;
  // The line has two ends: the bearing (mod 180) within ±90 of `prefer`.
  return wrap(target - 180 * Math.round((target - prefer) / 180));
}

/**
 * The map camera at story `progress`, written into `out` (no allocation). `start` is the main
 * showroom; `overview` is fitted to the screen by the caller. Before the flight it holds the
 * first stop, after it the overview.
 */
export function flightCamera(
  progress: number,
  start: { lat: number; lng: number },
  overview: Overview,
  out: MapCamera,
  stops: readonly (typeof REAL_MAP.stops)[number][] = REAL_MAP.stops,
): MapCamera {
  const t = rangeProgress(progress, REAL_MAP.timing.flight);
  let i = 0;
  while (i < stops.length - 2 && t > stops[i + 1]!.at) i++;
  const a = stops[i]!;
  const b = stops[i + 1]!;
  const k = smoothstep(a.at, b.at, t);
  const zoomOf = (s: (typeof stops)[number]) => (s.zoom === 'overview' ? overview.zoom : s.zoom);
  const bearingOf = (s: (typeof stops)[number]) =>
    s.bearing === 'overview' ? overview.bearing : s.bearing;
  const centre = lerp(a.centre, b.centre, k);
  out.lng = lerp(start.lng, overview.lng, centre);
  out.lat = lerp(start.lat, overview.lat, centre);
  out.zoom = lerp(zoomOf(a), zoomOf(b), k);
  out.pitch = lerp(a.pitch, b.pitch, k);
  out.bearing = lerp(bearingOf(a), bearingOf(b), k);
  return out;
}

/** Map opacity 0..1 at story `progress` (fades in under the ceiling white-out). */
export function mapOpacity(progress: number): number {
  return smoothstep(REAL_MAP.timing.fade.start, REAL_MAP.timing.fade.end, progress);
}
