/**
 * The real map's state (src/ui/RealMap.tsx), as a plain object read every frame (never React
 * state). While `covering` is true the map is fully opaque over the canvas: the 3D city stops
 * drawing (StoryRenderer) and stops writing marker positions (BranchGlows), and the map writes
 * them instead (src/store/cityMarkers.ts).
 */
export const realMap = {
  /** The map has loaded its style and drawn its first frame. */
  ready: false,
  /** The map is fully opaque over the 3D canvas. */
  covering: false,
  /** Current map opacity 0..1 (for tests and the debug panel). */
  opacity: 0,
  /** The visitor has moved the map themselves: scroll stops steering it until they scroll back
   *  into the flight. */
  userControlled: false,
};
