/**
 * The real map at the end of the story (src/ui/RealMap.tsx): every number and colour. Real
 * OpenStreetMap vector tiles from OpenFreeMap (no key, free for commercial use), drawn by
 * MapLibre GL in our own dusk style (style.ts), so the finale shows Addis Ababa's actual streets,
 * buildings and neighbourhoods, with Maika's showrooms at their real pins.
 */
import { CITY_HANDOVER } from '@/story/timeline';

export const REAL_MAP = {
  source: {
    /** OpenFreeMap's planet tiles (OpenMapTiles schema), glyphs and attribution. */
    tiles: 'https://tiles.openfreemap.org/planet',
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    attribution:
      '<a href="https://openfreemap.org" target="_blank" rel="noopener noreferrer">OpenFreeMap</a> © <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener noreferrer">OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>',
    /** Plain-text credit under the contact section. */
    credit: '© OpenStreetMap contributors · OpenMapTiles · OpenFreeMap',
    /** Label fonts the glyph server has. */
    font: ['Noto Sans Regular'],
    fontBold: ['Noto Sans Bold'],
  },

  timing: {
    /** Load the map engine (a lazy chunk) from this progress on, so it is ready by the ceiling. */
    preloadFrom: 0.8,
    /** The map fades in while the ceiling white-out is at its brightest (timeline.ts
     *  CITY_HANDOVER), and covers the 3D canvas from `end`. */
    fade: { start: CITY_HANDOVER.high.start + 0.002, end: CITY_HANDOVER.high.end },
    /** The flight out of the showroom, steered by scroll: from the main showroom straight down
     *  to the tilted overview of every showroom. */
    flight: { start: CITY_HANDOVER.high.start, end: 0.965 },
    /** From here the visitor can move the map: drag, pinch, Ctrl/⌘ + scroll, the buttons. */
    interactiveFrom: 0.97,
  },

  /** Camera stops of the flight (MapLibre zoom, pitch and bearing in degrees), at `at` 0..1 of
   *  `timing.flight`. The first frames the main showroom from straight above, the last is the
   *  overview fitted to every showroom (its zoom is worked out from the screen). Between stops
   *  the camera eases (smoothstep). `centre` 0..1 blends from the main showroom to the overview
   *  centre. The last stop's bearing is worked out from the screen too (overviewBearing). */
  stops: [
    { at: 0, zoom: 18.2, pitch: 0, bearing: -18, centre: 0 },
    { at: 0.35, zoom: 16, pitch: 30, bearing: -12, centre: 0.1 },
    { at: 0.7, zoom: 14.2, pitch: 48, bearing: -6, centre: 0.6 },
    { at: 1, zoom: 'overview', pitch: 52, bearing: 'overview', centre: 1 },
  ],
  /** Space around the showrooms in the overview (px), the bottom kept for the closing line. */
  overviewPadding: { top: 140, right: 90, bottom: 260, left: 90 },
  /** On phones (narrower than this, px) the padding shrinks to this (the top clears the hint
   *  pill under the header). */
  phoneWidth: 700,
  /** Screens shorter than this (px, a phone on its side) count as phones too for the folded
   *  map credit. */
  shortHeight: 520,
  overviewPaddingPhone: { top: 180, right: 40, bottom: 240, left: 40 },
  /** On short or narrow screens no side's padding exceeds this share of the screen (so the fit
   *  always has room). */
  overviewPaddingMaxShare: { x: 0.2, y: 0.3 },
  /** The overview turns the map so the showrooms spread along the screen's long side (flight.ts
   *  overviewBearing): across on wide screens, bottom to top on screens taller than this
   *  (height / width), so close showrooms still sit apart on a phone. */
  portraitRatio: 1.15,
  /** The overview never zooms in further than this (one close showroom alone). */
  overviewMaxZoom: 15,
  /** The overview is fitted flat, then refined this many times through the real tilted camera
   *  (each pass projects the showrooms and corrects the zoom and centre). */
  overviewFitSteps: 3,

  /** Where the visitor may go once the map is theirs: Addis Ababa and around. */
  bounds: [
    [38.55, 8.8],
    [39.05, 9.2],
  ] as [[number, number], [number, number]],
  minZoom: 10.5,
  maxZoom: 19,
  maxPitch: 65,

  /** Dusk palette, matching the story's city (src/scenes/city/config.ts CITY.look and
   *  timeline.ts ATMOSPHERE): deep blue ground, cool water, quiet parks, roads lit warm like
   *  street lights, buildings in blue clay with warm tops. */
  colours: {
    background: '#141b29',
    landuse: '#18202f',
    park: '#172a2a',
    wood: '#162826',
    water: '#0d1624',
    waterLine: '#1d2b42',
    building: '#26314a',
    buildingTop: '#3a3f55',
    roadMinor: '#2a3550',
    roadMajor: '#b9875a',
    roadMajorGlow: '#ffb878',
    roadMotorway: '#e0a56c',
    rail: '#3a4560',
    label: '#c9c3b8',
    labelHalo: '#141b29',
    labelSuburb: '#8f97ab',
    sky: '#1f2942',
    horizon: '#3a3550',
  },
  /** 3D buildings: extruded from OSM heights (else this many metres), from this zoom. */
  buildings: { minZoom: 13, defaultHeight: 6, opacity: 0.92 },

  /** Showroom pins drawn by the map itself (under the HTML buttons): a warm glow per showroom. */
  pin: { core: 7, halo: 26, colour: '#ffb878' },

  /** Per tier: drawing-buffer pixel ratio cap and 3D buildings. */
  tiers: {
    low: { pixelRatio: 1, buildings: false },
    medium: { pixelRatio: 1.5, buildings: true },
    high: { pixelRatio: 2, buildings: true },
  },
} as const;

export type FlightStop = (typeof REAL_MAP.stops)[number];
