/**
 * City finale (Stage 10): every number for the map, its look, the rise out of the last showroom and
 * the branch markers. Lengths in scene units unless they say metres (m); the map is a scale model
 * (`map.scale` scene units per metre on the ground). Colours are the dusk palette from CLAUDE.md:
 * dusk blue air, soft clay buildings, warm points of light.
 */
import type { Tier } from '@/three/quality/tiers';

export const CITY = {
  map: {
    /** Scene units per metre: a 1:200 model, so the branches (about 6 km apart) span ~30 units. */
    scale: 1 / 200,
    /** Building heights are exaggerated this much so the city reads as a model from high up. */
    heightScale: 2.5,
    /** OSM buildings without a height or level tag get this height (m), or levels x this (m). */
    defaultHeight: 9,
    levelHeight: 3.2,
    /** Padding (m) around the branches for the map's bounding box. */
    padMetres: 1600,
    /** The ground plane reaches this far past the map (units), lost in the fog at the horizon. */
    groundMargin: 400,
    /** The ground plane sits this far (units) under the map and is pushed back in depth, so the
     *  map (or the low tier's image) never z-fights it from high up. */
    groundDrop: 0.04,
    /** Shipped files (written by scripts/generate-map.ts, then `npm run assets`). */
    model: '/models/city/map.glb',
    manifest: '/models/city/map.json',
    image: '/textures/city/map-low.webp',
    /** Anisotropic filtering for the low tier's map image (seen at a grazing angle). */
    imageAnisotropy: 4,
  },
  /** Google Photorealistic 3D Tiles (GoogleTiles.tsx), used when NEXT_PUBLIC_GOOGLE_MAPS_API_KEY
   *  is set; the stand-in model otherwise. */
  tiles: {
    url: 'https://tile.googleapis.com/v1/3dtiles/root.json',
    /** Ground height (m above the WGS84 ellipsoid) at the last room's branch: the tileset is
     *  lowered by this much so the ground meets the showroom floor. Addis Ababa's centre stands
     *  about 2,350 m up; check it against the tiles once the key is in. */
    groundHeight: 2350,
    /** Draco decoder for the tiles' meshes: Google's own CDN, the same host as the tiles. */
    dracoPath: 'https://www.gstatic.com/draco/versioned/decoders/1.5.6/',
    /** Google's logo for the attribution (their terms require it next to the data credits): a
     *  file Google provides, to be added under public/ with the key. null: text credits only. */
    logo: null as string | null,
    /** Tiles kept in memory, and the attribution overlay (shown from the ceiling on). */
    cacheTiles: 600,
    attributionId: 'google-tiles-attribution',
    attributionShow: { start: 0.896, end: 0.9 },
    attributionStyle: {
      left: 'auto',
      right: '16px',
      bottom: '72px',
      top: 'auto',
      width: 'auto',
      height: 'auto',
      maxWidth: '50vw',
      font: '11px/1.4 var(--font-sans, sans-serif)',
      color: '#e9e3d8',
      opacity: '0',
      transition: 'opacity 0.6s ease',
      pointerEvents: 'none',
      textAlign: 'right',
    } as Record<string, string>,
    /** The credit under the contact section while the tiles are the city. */
    credit: 'Map data ©Google',
    /** Daylight photogrammetry multiplied toward dusk (the tiles are unlit). */
    dusk: '#7f88a6',
  },
  look: {
    ground: '#2b3240',
    building: '#b9a58f',
    buildingRoughness: 0.9,
    /** Streets a step lighter than the ground, main roads two, so real OSM streets read as a
     *  grid from the overview (the stand-in's few wide roads needed less). */
    road: '#475064',
    mainRoad: '#626b82',
    water: '#1f3550',
    park: '#33413a',
    /** Dusk sky and its bounce off the ground, and a low cool key light from the west. */
    sky: '#6a7aa0',
    groundBounce: '#3a2f28',
    hemi: 1.15,
    /** The last of the sun, low in the west: a soft warm grey so the clay still reads as clay. */
    key: { colour: '#d8c2b0', intensity: 1.5, direction: [-0.75, 0.38, 0.3] as const },
  },
  lights: {
    /** Warm street lights along main roads: one every this many metres, point size (px at 1 unit
     *  away, scaled by distance) and colour. */
    spacingMetres: 120,
    size: 26,
    colour: '#ffb46a',
    /** Each light breathes a little (twinkle amount and speed). */
    twinkle: 0.25,
    twinkleSpeed: 0.8,
    /** Lights sit this far (m) above the road so they never z-fight it. */
    heightMetres: 6,
    /** Far lights never shrink below this (px); their brightness drops instead, so the city
     *  becomes a fine warm dust from high up rather than vanishing. */
    minSize: 2.6,
    /** Far lights held at the floor size dim, but never below this. */
    dimFloor: 0.5,
    /** Overall brightness of a light (additive). */
    intensity: 1.1,
  },
  markers: {
    /** Branch light: a warm core (point size px at 1 unit) with a soft bloom-like spread around
     *  it, about 2700 K, steady (a lit building reads as light, not as a pin). */
    size: 120,
    halo: 0.32,
    colour: '#ffb878',
    /** Barely-there shimmer (real lights through dusk air are never quite still). */
    pulse: 0.04,
    pulsePeriod: 5.5,
    /** Around each branch, the lit windows and lamps of its street: this many small warm points
     *  scattered within this radius (m), their size (px at 1 unit) and colour; they shimmer a
     *  little each. */
    cluster: {
      count: 26,
      radiusMetres: 70,
      size: 16,
      minSize: 2.2,
      colour: '#ffcb94',
      twinkle: 0.12,
      speed: 0.6,
      halo: 0.2,
    },
    /** Markers (glow and HTML labels) fade in over this progress range. */
    show: { start: 0.905, end: 0.93 },
    /** Labels sit this far above the marker on screen (px). */
    labelOffset: 18,
    /** Glows never shrink below this (px), and sit this far above the ground (units) so roofs
     *  never cut them. They draw over the model: they are the way-finding. */
    minSize: 16,
    lift: 0.12,
    /** Markers sink into the fog less than the model (a fraction of the scene's density). */
    fog: 0.5,
  },
  /** The ceiling white-out (showroom -> city, timeline.ts CITY_HANDOVER): a warm off-white (never
   *  pure white) that peaks at this strength in the middle of the window, where the worlds swap. */
  whiteOut: { colour: '#eee7dc', peak: 0.93 },
  rise: {
    /** Camera keyframes of the rise, relative to the last room. `look` is how far the camera looks
     *  up while it still stands in the room (units above eye height at the room centre). */
    start: 0.886,
    look: 1.1,
    /** The ceiling crossing: the white-out window is centred on it (timeline.ts CITY_HANDOVER). */
    cross: 0.898,
    /** The last room's own glow comes up over this range, as the camera clears the ceiling. */
    glow: { start: 0.896, end: 0.906 },
    /** Above the roof: height over the ceiling and how far south it stands (`back`), looking down
     *  just ahead of the room toward the map centre, so the room's glow is in the frame. */
    above: { at: 0.912, height: 2.2, ahead: 0.8, back: 1.4 },
    /** Climbing: height (units over the map) and pitch (rad below level) at these progress values.
     *  The camera looks at a point that drifts from the last room's glow toward the map centre. */
    climb: [
      { at: 0.94, height: 9, pitch: 1.05 },
      { at: 0.97, height: 22, pitch: 1.0 },
    ],
    /** The closing overview: the camera frames every branch (plus this margin, units) from the
     *  south, at this pitch (rad below level) and lens; `step` is how much further it backs off
     *  per try while fitting (frame.ts overviewPosition); `bottomClear` is the share of the
     *  screen height at the bottom kept free of markers, for the closing line. */
    overview: { margin: 3, pitch: 0.95, fov: 45, step: 1.03, bottomClear: 0.3 },
  },
} as const;

/** Per-tier city settings: the low tier shows a pre-rendered map image (scripts/generate-map.ts)
 *  on one plane instead of the 3D model, and fewer street lights. With Google tiles, every tier
 *  streams them, at this screen-space error (px: higher loads coarser tiles, fewer draw calls). */
export const CITY_TIERS: Record<Tier, { model: boolean; lights: number; tilesError: number }> = {
  low: { model: false, lights: 0.35, tilesError: 28 },
  medium: { model: true, lights: 0.7, tilesError: 18 },
  high: { model: true, lights: 1, tilesError: 10 },
};
