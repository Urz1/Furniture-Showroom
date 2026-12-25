/**
 * Latitude / longitude to map space, pure (unit-tested). The city is small (a few km), so a local
 * equirectangular projection about one origin is accurate to well under 0.1 % across it. East is
 * +x and north is -z; one metre on the ground is `scale` scene units.
 */

export interface LatLng {
  lat: number;
  lng: number;
}

/** Mean Earth radius (m), IUGG. */
export const EARTH_RADIUS = 6_371_008.8;
const RAD = Math.PI / 180;

/** East and north offsets (m) of a point from the origin. */
export function toLocalMetres(p: LatLng, origin: LatLng): { east: number; north: number } {
  return {
    east: EARTH_RADIUS * (p.lng - origin.lng) * RAD * Math.cos(origin.lat * RAD),
    north: EARTH_RADIUS * (p.lat - origin.lat) * RAD,
  };
}

/** The inverse of toLocalMetres. */
export function fromLocalMetres(east: number, north: number, origin: LatLng): LatLng {
  return {
    lat: origin.lat + north / EARTH_RADIUS / RAD,
    lng: origin.lng + east / (EARTH_RADIUS * Math.cos(origin.lat * RAD)) / RAD,
  };
}

/** Where the map sits in the scene: the origin's lat/lng lands on (x, z), `scale` units per metre. */
export interface MapFrame {
  origin: LatLng;
  anchor: readonly [number, number];
  scale: number;
}

/** A lat/lng in scene units (x, z) on the map plane. */
export function toMap(p: LatLng, frame: MapFrame): [number, number] {
  const m = toLocalMetres(p, frame.origin);
  return [frame.anchor[0] + m.east * frame.scale, frame.anchor[1] - m.north * frame.scale];
}

/** Map metres (east, north) from the origin into scene units (x, z). The generator writes the
 *  map in these metres, so the scene only scales and places it. */
export function metresToMap(east: number, north: number, frame: MapFrame): [number, number] {
  return [frame.anchor[0] + east * frame.scale, frame.anchor[1] - north * frame.scale];
}

/** Great-circle distance (m), for tests and the generator's bounding box. */
export function haversine(a: LatLng, b: LatLng): number {
  const dLat = (b.lat - a.lat) * RAD;
  const dLng = (b.lng - a.lng) * RAD;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS * Math.asin(Math.sqrt(h));
}

/** The bounding box (south, west, north, east) around points, padded by `padMetres`. */
export function boundsAround(points: readonly LatLng[], padMetres: number) {
  const lat0 = points.reduce((s, p) => s + p.lat, 0) / points.length;
  const dLat = padMetres / EARTH_RADIUS / RAD;
  const dLng = padMetres / (EARTH_RADIUS * Math.cos(lat0 * RAD)) / RAD;
  return {
    south: Math.min(...points.map((p) => p.lat)) - dLat,
    west: Math.min(...points.map((p) => p.lng)) - dLng,
    north: Math.max(...points.map((p) => p.lat)) + dLat,
    east: Math.max(...points.map((p) => p.lng)) + dLng,
  };
}

/** Google Maps directions to a point (no API key; opens the app on phones). */
export function directionsUrl(p: LatLng): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${p.lat.toFixed(6)}%2C${p.lng.toFixed(6)}`;
}
