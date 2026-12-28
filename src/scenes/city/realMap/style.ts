/**
 * The real map's style (MapLibre style spec), drawn from the OpenMapTiles layers on OpenFreeMap:
 * the story's dusk palette (config.ts REAL_MAP.colours), warm lit main roads, extruded buildings
 * and quiet labels (neighbourhoods and main roads, in English then Amharic). Pure data, no
 * MapLibre import, so it is unit-testable and costs nothing until the map loads.
 */
import type { StyleSpecification } from 'maplibre-gl';
import { REAL_MAP } from './config';

const C = REAL_MAP.colours;
const SRC = 'openmaptiles';

/** Road classes by weight. */
const MINOR = ['minor', 'service', 'track', 'path'];
const MAJOR = ['primary', 'secondary', 'tertiary', 'trunk'];

/** "Bole" / "ቦሌ": the English name, with the Amharic below when the tiles have it. */
const NAME = [
  'case',
  ['has', 'name:am'],
  [
    'concat',
    ['coalesce', ['get', 'name:en'], ['get', 'name:latin'], ['get', 'name']],
    '\n',
    ['get', 'name:am'],
  ],
  ['coalesce', ['get', 'name:en'], ['get', 'name:latin'], ['get', 'name']],
];
const ROAD_NAME = ['coalesce', ['get', 'name:en'], ['get', 'name:latin'], ['get', 'name']];

/** Width by zoom (px), exponential like real map styles. */
const width = (z10: number, z18: number) => [
  'interpolate',
  ['exponential', 1.5],
  ['zoom'],
  10,
  z10,
  18,
  z18,
];

export function realMapStyle(buildings: boolean): StyleSpecification {
  const s = REAL_MAP.source;
  const layers: unknown[] = [
    { id: 'background', type: 'background', paint: { 'background-color': C.background } },
    {
      id: 'landuse',
      type: 'fill',
      source: SRC,
      'source-layer': 'landuse',
      paint: { 'fill-color': C.landuse },
    },
    {
      id: 'park',
      type: 'fill',
      source: SRC,
      'source-layer': 'park',
      paint: { 'fill-color': C.park },
    },
    {
      id: 'wood',
      type: 'fill',
      source: SRC,
      'source-layer': 'landcover',
      filter: ['match', ['get', 'class'], ['wood', 'grass', 'farmland'], true, false],
      paint: { 'fill-color': C.wood, 'fill-opacity': 0.8 },
    },
    {
      id: 'water',
      type: 'fill',
      source: SRC,
      'source-layer': 'water',
      paint: { 'fill-color': C.water },
    },
    {
      id: 'waterway',
      type: 'line',
      source: SRC,
      'source-layer': 'waterway',
      paint: { 'line-color': C.waterLine, 'line-width': width(0.6, 4) },
    },
    {
      id: 'road-minor',
      type: 'line',
      source: SRC,
      'source-layer': 'transportation',
      filter: ['match', ['get', 'class'], MINOR, true, false],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': C.roadMinor, 'line-width': width(0.4, 9) },
    },
    {
      id: 'rail',
      type: 'line',
      source: SRC,
      'source-layer': 'transportation',
      filter: ['match', ['get', 'class'], ['rail', 'transit'], true, false],
      paint: { 'line-color': C.rail, 'line-width': width(0.6, 3), 'line-dasharray': [2, 2] },
    },
    // The lit main roads: a soft warm glow under a thin warm line, like street lights at dusk.
    {
      id: 'road-major-glow',
      type: 'line',
      source: SRC,
      'source-layer': 'transportation',
      filter: ['match', ['get', 'class'], [...MAJOR, 'motorway'], true, false],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': C.roadMajorGlow,
        'line-width': width(4, 34),
        'line-blur': width(3, 22),
        'line-opacity': 0.16,
      },
    },
    {
      id: 'road-major',
      type: 'line',
      source: SRC,
      'source-layer': 'transportation',
      filter: ['match', ['get', 'class'], MAJOR, true, false],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': C.roadMajor,
        'line-width': width(0.6, 14),
        // Quieter when far out, so the overview reads as a city, not a road diagram.
        'line-opacity': ['interpolate', ['linear'], ['zoom'], 12, 0.5, 16, 0.85],
      },
    },
    {
      id: 'road-motorway',
      type: 'line',
      source: SRC,
      'source-layer': 'transportation',
      filter: ['==', ['get', 'class'], 'motorway'],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': C.roadMotorway, 'line-width': width(1.2, 18) },
    },
    buildings
      ? {
          id: 'building-3d',
          type: 'fill-extrusion',
          source: SRC,
          'source-layer': 'building',
          minzoom: REAL_MAP.buildings.minZoom,
          paint: {
            // Taller buildings catch more of the last light at the top.
            'fill-extrusion-color': [
              'interpolate',
              ['linear'],
              ['coalesce', ['get', 'render_height'], REAL_MAP.buildings.defaultHeight],
              0,
              C.building,
              40,
              C.buildingTop,
            ],
            'fill-extrusion-height': [
              'coalesce',
              ['get', 'render_height'],
              REAL_MAP.buildings.defaultHeight,
            ],
            'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
            'fill-extrusion-opacity': REAL_MAP.buildings.opacity,
          },
        }
      : {
          id: 'building-flat',
          type: 'fill',
          source: SRC,
          'source-layer': 'building',
          minzoom: REAL_MAP.buildings.minZoom,
          paint: { 'fill-color': C.building },
        },
    {
      id: 'road-name',
      type: 'symbol',
      source: SRC,
      'source-layer': 'transportation_name',
      minzoom: 14,
      filter: ['match', ['get', 'class'], [...MAJOR, 'motorway'], true, false],
      layout: {
        'symbol-placement': 'line',
        'text-field': ROAD_NAME,
        'text-font': s.font,
        'text-size': 11,
        'text-letter-spacing': 0.04,
      },
      paint: { 'text-color': C.label, 'text-halo-color': C.labelHalo, 'text-halo-width': 1.4 },
    },
    {
      id: 'place-suburb',
      type: 'symbol',
      source: SRC,
      'source-layer': 'place',
      filter: ['match', ['get', 'class'], ['suburb', 'neighbourhood', 'quarter'], true, false],
      layout: {
        'text-field': NAME,
        'text-font': s.font,
        'text-size': ['interpolate', ['linear'], ['zoom'], 11, 10, 16, 13],
        'text-transform': 'uppercase',
        'text-letter-spacing': 0.18,
        'text-max-width': 8,
      },
      paint: {
        'text-color': C.labelSuburb,
        'text-halo-color': C.labelHalo,
        'text-halo-width': 1.4,
      },
    },
    {
      id: 'place-city',
      type: 'symbol',
      source: SRC,
      'source-layer': 'place',
      maxzoom: 12.5,
      filter: ['match', ['get', 'class'], ['city', 'town'], true, false],
      layout: {
        'text-field': NAME,
        'text-font': s.fontBold,
        'text-size': 15,
        'text-letter-spacing': 0.2,
        'text-transform': 'uppercase',
      },
      paint: { 'text-color': C.label, 'text-halo-color': C.labelHalo, 'text-halo-width': 1.6 },
    },
  ];
  return {
    version: 8,
    glyphs: s.glyphs,
    sources: { [SRC]: { type: 'vector', url: s.tiles, attribution: s.attribution } },
    sky: {
      'sky-color': C.sky,
      'horizon-color': C.horizon,
      'fog-color': C.background,
      'sky-horizon-blend': 0.6,
      'horizon-fog-blend': 0.7,
      'fog-ground-blend': 0.6,
    },
    layers: layers as StyleSpecification['layers'],
  };
}
