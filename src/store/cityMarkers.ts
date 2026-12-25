/**
 * Where the branch markers are on screen, written each frame by the city scene (no allocation)
 * and read by the HTML markers (src/ui/CityMarkers.tsx), which position real buttons over the
 * glows. CSS pixels from the top left of the viewport.
 */
/** Up to this many branches (a fixed size, so nothing is reallocated per frame). */
export const MAX_CITY_MARKERS = 16;

export const cityScreen = {
  x: new Float32Array(MAX_CITY_MARKERS),
  y: new Float32Array(MAX_CITY_MARKERS),
  /** 1 when the marker is in front of the camera and on screen. */
  onScreen: new Uint8Array(MAX_CITY_MARKERS),
  count: 0,
  /** Marker fade 0..1 (CITY.markers.show); 0 also when the city is not mounted. */
  opacity: 0,
  /** Bumped on every write, so the reader can skip unchanged frames. */
  version: 0,
};
