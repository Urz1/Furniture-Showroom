/**
 * npm run generate-map              builds the city model from the cached OSM download
 *                                   (assets-src/city/overpass.json), or the stand-in if there is none
 * npm run generate-map -- --standin always builds the synthetic stand-in city
 * npm run generate-map -- --fetch   downloads OpenStreetMap data from the Overpass API into the
 *                                   cache first (network; the build itself never calls Overpass)
 *
 * Writes:
 *   assets-src/city/map.glb             buildings (one merged mesh), roads, main roads, water,
 *                                       parks and street lights (points), in metres about the
 *                                       origin; `npm run assets` optimises it into public/models/city/
 *   public/textures/city/map-low.webp   the low tier's pre-rendered top-down map
 *   src/scenes/city/map-manifest.json   source (osm | standin), attribution, origin, bounds
 *
 * The origin is the branch the walk ends in (src/scenes/city/frame.ts), so the scene only scales
 * and places the model.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Document, NodeIO, Primitive } from '@gltf-transform/core';
import sharp from 'sharp';
import { stagingRooms } from '@/content/staging';
import { CITY } from '@/scenes/city/config';
import { CITY_PLAN } from '@/scenes/city/frame';
import { boundsAround, toLocalMetres } from '@/scenes/city/project';
import {
  areaMesh,
  buildingMesh,
  featherEdges,
  LAYER_Y,
  lightPositions,
  mapSvg,
  overpassQuery,
  parseOverpass,
  ribbonMesh,
  standinCity,
  type MapBounds,
  type MapData,
  type MeshArrays,
  type OverpassElement,
} from './lib/cityMap';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = join(root, 'assets-src', 'city', 'overpass.json');
const MODEL_OUT = join(root, 'assets-src', 'city', 'map.glb');
const IMAGE_OUT = join(root, 'public', CITY.map.image);
const MANIFEST_OUT = join(root, 'src', 'scenes', 'city', 'map-manifest.json');
const OVERPASS_URL = 'https://overpass-api.de/api/interpreter';
/** Low tier image: longest side (px) and WebP quality. */
const IMAGE_SIZE = 2048;
const IMAGE_QUALITY = 78;
/** Buildings thin out over this band (m) at the map's edges, its inner edge bent by `wobble`. */
const FEATHER = { width: 1400, wobble: 500 };
/** OSM limits for the frame budget (see src/scenes/city/README.md). */
const OSM = { maxBuildings: 30000, tolerance: 1.5 };
/** The look of the low tier image (a top-down model at dusk, matching the 3D colours). */
const SVG_COLOURS = {
  ground: CITY.look.ground,
  building: CITY.look.building,
  shadow: '#1d222d',
  road: CITY.look.road,
  mainRoad: CITY.look.mainRoad,
  water: CITY.look.water,
  park: CITY.look.park,
  light: CITY.lights.colour,
};
/** Street-light dot radius (px) in the low tier image. */
const IMAGE_LIGHT_RADIUS = 1.3;

const origin = CITY_PLAN.frame.origin;
const project = (lat: number, lng: number): [number, number] => {
  const m = toLocalMetres({ lat, lng }, origin);
  return [m.east, m.north];
};

function mapBounds(): { latlng: ReturnType<typeof boundsAround>; metres: MapBounds } {
  const latlng = boundsAround(
    stagingRooms.map((b) => b.coordinates),
    CITY.map.padMetres,
  );
  const [minX, minY] = project(latlng.south, latlng.west);
  const [maxX, maxY] = project(latlng.north, latlng.east);
  return { latlng, metres: { minX, maxX, minY, maxY } };
}

async function fetchOverpass(): Promise<void> {
  const query = overpassQuery(mapBounds().latlng);
  console.log(`Fetching OpenStreetMap data from ${OVERPASS_URL} ...`);
  const res = await fetch(OVERPASS_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'generate-map' },
    body: `data=${encodeURIComponent(query)}`,
  });
  if (!res.ok) throw new Error(`Overpass answered ${res.status} ${res.statusText}`);
  const text = await res.text();
  mkdirSync(dirname(CACHE), { recursive: true });
  writeFileSync(CACHE, text);
  console.log(`Cached ${(text.length / 1e6).toFixed(1)} MB in ${relative(root, CACHE)}`);
}

function loadData(forceStandin: boolean): MapData {
  const { metres } = mapBounds();
  if (!forceStandin && existsSync(CACHE)) {
    const json = JSON.parse(readFileSync(CACHE, 'utf8')) as { elements: OverpassElement[] };
    return parseOverpass(json.elements, {
      bounds: metres,
      project,
      defaultHeight: CITY.map.defaultHeight,
      levelHeight: CITY.map.levelHeight,
      ...OSM,
    });
  }
  const centre: [number, number] = [
    (metres.minX + metres.maxX) / 2,
    (metres.minY + metres.maxY) / 2,
  ];
  return standinCity(metres, centre);
}

function writeModel(data: MapData): Promise<void> {
  const doc = new Document();
  const buffer = doc.createBuffer();
  const scene = doc.createScene('city');
  const accessor = (
    type: 'VEC3' | 'SCALAR',
    array: Float32Array<ArrayBuffer> | Uint32Array<ArrayBuffer>,
  ) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer);

  const add = (name: string, mesh: MeshArrays) => {
    if (mesh.indices.length === 0) return;
    const prim = doc
      .createPrimitive()
      .setAttribute('POSITION', accessor('VEC3', mesh.positions))
      .setAttribute('NORMAL', accessor('VEC3', mesh.normals))
      .setIndices(accessor('SCALAR', mesh.indices))
      .setMaterial(doc.createMaterial(name).setRoughnessFactor(1).setMetallicFactor(0));
    if (mesh.colours) prim.setAttribute('COLOR_0', accessor('VEC3', mesh.colours));
    scene.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim)));
  };

  add('buildings', buildingMesh(data.buildings));
  add(
    'roads',
    ribbonMesh(
      data.roads.filter((r) => !r.main),
      LAYER_Y.road,
    ),
  );
  add(
    'mainRoads',
    ribbonMesh(
      data.roads.filter((r) => r.main),
      LAYER_Y.mainRoad,
    ),
  );
  add('waterways', ribbonMesh(data.waterways, LAYER_Y.water));
  add('water', areaMesh(data.water, LAYER_Y.water));
  add('parks', areaMesh(data.parks, LAYER_Y.park));

  const lights = lightPositions(data.roads, CITY.lights.spacingMetres, CITY.lights.heightMetres);
  const prim = doc
    .createPrimitive()
    .setMode(Primitive.Mode.POINTS!)
    .setAttribute('POSITION', accessor('VEC3', lights))
    .setMaterial(doc.createMaterial('lights'));
  scene.addChild(doc.createNode('lights').setMesh(doc.createMesh('lights').addPrimitive(prim)));

  mkdirSync(dirname(MODEL_OUT), { recursive: true });
  return new NodeIO().write(MODEL_OUT, doc);
}

async function writeImage(data: MapData): Promise<void> {
  const lights = lightPositions(data.roads, CITY.lights.spacingMetres, 0);
  const { svg } = mapSvg(data, SVG_COLOURS, IMAGE_SIZE, {
    positions: lights,
    radius: IMAGE_LIGHT_RADIUS,
  });
  mkdirSync(dirname(IMAGE_OUT), { recursive: true });
  await sharp(Buffer.from(svg)).webp({ quality: IMAGE_QUALITY }).toFile(IMAGE_OUT);
}

function writeManifest(data: MapData): void {
  const manifest = {
    $comment: 'Written by scripts/generate-map.ts. Do not edit by hand.',
    source: data.source,
    attribution:
      data.source === 'osm'
        ? '© OpenStreetMap contributors'
        : 'Stand-in city layout (not real streets) until map data is approved',
    origin,
    /** Map extent in metres east / north of the origin. */
    bounds: Object.fromEntries(
      Object.entries(data.bounds).map(([k, v]) => [k, Math.round(v)]),
    ) as unknown as MapBounds,
    counts: {
      buildings: data.buildings.length,
      roads: data.roads.length,
      parks: data.parks.length,
    },
  };
  writeFileSync(MANIFEST_OUT, `${JSON.stringify(manifest, null, 2)}\n`);
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  if (args.includes('--fetch')) await fetchOverpass();
  const raw = loadData(args.includes('--standin'));
  const data = featherEdges(raw, FEATHER.width, FEATHER.wobble);
  await writeModel(data);
  await writeImage(data);
  writeManifest(data);
  console.log(
    `City map (${data.source}): ${data.buildings.length} buildings, ${data.roads.length} roads, ` +
      `${data.parks.length} parks -> ${relative(root, MODEL_OUT)}, ${relative(root, IMAGE_OUT)}`,
  );
  console.log('Next: npm run assets (optimises the model into public/models/city/).');
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
