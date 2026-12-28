# City (scene 6, finale)

**Scroll range:** 0.88 – 1.00 (the rise starts at 0.886, after the last room's hold).

The camera tips its gaze up in the last showroom and rises through the ceiling. A soft warm
white-out at the ceiling plane hides the change of world (StoryRenderer, `CITY_HANDOVER` in
`timeline.ts`, composite kind 3 in `grainWipe.ts`). Above the roof, that room is now one warm
glowing point: its own branch, which lies exactly under the room. The camera climbs, higher and
further back, into a dusk model of the city, then frames every branch for the closing line.
After the story, the HTML contact section (`src/ui/Contact.tsx`) scrolls up over the map.

## Parts

| File                | What it does                                                                                                                                                                                                                                                   |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `project.ts`        | lat/lng to map units (local equirectangular about one origin: under 0.1 % error across the city), haversine, bbox, the Google Maps directions URL. Pure, tested.                                                                                               |
| `frame.ts`          | Where the map sits: origin = the last room's branch, anchored under that room on the showroom floor plane. The rise keyframes (`cityKeyframes`, joined in by `cameraPathStore`) and the closing overview, fitted by projecting every marker (`framesMarkers`). |
| `config.ts`         | Every number: scale (1:200, heights x2.5), dusk palette, street lights, markers, the rise, the white-out, per-tier settings.                                                                                                                                   |
| `CityMap.tsx`       | Ground plane; the glTF model (buildings, roads, main roads, water, parks) with our own materials; street lights as additive points. Low tier: the pre-rendered map image on one plane.                                                                         |
| `BranchGlows.tsx`   | The branch lights (a steady warm core and the lit street around it, drawn over the model) and their screen positions for the HTML markers (`src/store/cityMarkers.ts`).                                                                                        |
| `GoogleTiles.tsx`   | The real city from Google Photorealistic 3D Tiles, only with a key (`tilesKey.ts`).                                                                                                                                                                            |
| `glowMaterial.ts`   | Shared point-glow shader: size falls with distance to a floor, then dims; hand-applied fog.                                                                                                                                                                    |
| `map-manifest.json` | Written by the generator: source (`osm` or `standin`), attribution, origin, bounds.                                                                                                                                                                            |

The HTML side: `src/ui/CityMarkers.tsx` (real buttons over the glows, 44 px targets; hover or tap
opens the card with address, hours, "Get directions" and the phone, shown as demo text while
`phoneIsDemo`), `src/ui/Contact.tsx` and `src/ui/ContactForm.tsx` (posts to the stubbed server
action in `src/app/actions.ts`), and the portrait fit (`src/story/portraitFit.ts`,
`PORTRAIT_FIT` in timeline.ts) that keeps every branch in frame on tall phones.

## The real map (MapLibre + OpenFreeMap): the city's closing view

After the climb the 3D city hands over to a real, navigable street map of Addis Ababa
(`realMap/`, mounted by `src/ui/RealMap.tsx`). It is free and needs no key: MapLibre GL JS
(BSD-3) draws OpenStreetMap vector tiles from OpenFreeMap (OpenMapTiles schema) in our own dusk
style (`realMap/style.ts`), with 3D buildings on medium and high tiers.

- **Hand-over.** The map is a fixed HTML layer over the canvas. It fades in under the ceiling
  white-out (`REAL_MAP.timing.fade`, inside timeline.ts `CITY_HANDOVER`); once it covers the
  screen, `StoryRenderer` skips the 3D frame and `BranchGlows` stops writing marker positions.
- **Flight.** Scroll steers the map camera (`realMap/flight.ts`) from straight above the main
  showroom to a tilted overview of every showroom. The overview is fitted to the screen through
  the real tilted camera (`overviewFitSteps`), and turned so the showrooms spread along the
  screen's long side (`overviewBearing`): north up on wide screens, the line from the main
  showroom running bottom to top on phones (the two close Maika showrooms stay apart).
- **Navigation.** From `REAL_MAP.timing.interactiveFrom` the visitor can drag, pinch, use
  Ctrl/⌘ + scroll and the zoom/compass buttons. Cooperative gestures keep a plain wheel or
  one-finger swipe scrolling the page. Limits: `REAL_MAP.bounds`, zoom 10.5 to 19.
- **Markers.** The engine projects each showroom into `cityScreen`, so the same HTML buttons and
  card (src/ui/CityMarkers.tsx) work on the map. Long names wrap before half the screen, so one
  side of any pin always has room for the label.
- **Pins.** `src/content/branches.ts`, from Maika's Google Maps links.
- **Loading.** The engine and MapLibre are a lazy chunk, fetched from progress 0.8; if it fails,
  the 3D city stays. Initial JS is unchanged (the overlay reads `src/store/storyProgress.ts`,
  never storyState, which imports three.js).
- **Reduced motion.** No flight: the overview fades in.
- **Credit.** MapLibre's attribution control on the map (folded to its ⓘ on phones), plus
  "© OpenStreetMap contributors · OpenMapTiles · OpenFreeMap" under the contact section.

## The map

`npm run generate-map` (scripts/generate-map.ts, logic in scripts/lib/cityMap.ts) writes
`assets-src/city/map.glb`, `public/textures/city/map-low.webp` and `map-manifest.json`; then
`npm run assets` optimises the model (Meshopt) into `public/models/city/`. Building footprints are
merged into one mesh (height from OSM `height`, else `building:levels` x 3.2 m, else 9 m), roads
are ribbons (width by class), water and parks are flat areas, street lights sit along main roads.
Buildings thin out toward the map's edges so the model dissolves into the dusk.

- **Source today: real streets.** OpenStreetMap data for central Addis Ababa, fetched once on
  2026-12-27 into `assets-src/city/overpass.json` (14.6 MB, in Git LFS): 8,725 buildings and 7,412
  roads after the edge fade. The UI credits "© OpenStreetMap contributors" (ODbL). The fetch took
  about 17 minutes of Overpass server time; Node's fetch dropped the long transfer once, so a
  re-fetch with curl and the query from `overpassQuery()` is the reliable path.
- **Stand-in:** `npm run generate-map -- --standin` still builds the deterministic synthetic city
  (seeded grid, ring road, river, parks), which says it is not real streets in place of the credit.
- **Real streets:** `npm run generate-map -- --fetch` downloads OpenStreetMap data from the
  Overpass API (overpass-api.de) once into `assets-src/city/overpass.json` (cached; the build
  never calls Overpass), then builds from it. The attribution "© OpenStreetMap contributors"
  then shows under the contact section. Buildings are capped at the 30,000 largest footprints for
  the frame budget. Multipolygon relations are not read (a stylised model; large parks and lakes
  mapped as relations will be missing).

## Budgets (OpenStreetMap, high tier, closing view)

10 draw calls, ~163k triangles; shipped city assets 2.1 MB (budget 3 MB; the stand-in was
1.5 MB).

## Low tier

No 3D model: the pre-rendered image (street lights baked in as warm dots) on one plane, lit by the
same dusk light, with the same glows and HTML markers.

## The real city: Google Photorealistic 3D Tiles

`GoogleTiles.tsx` streams Google's Photorealistic 3D Tiles (Map Tiles API) with
3d-tiles-renderer (Apache-2.0). It is used only when a key is set, so without one nothing
changes and the tiles code is never loaded (`tilesKey.ts`, a lazy import in `index.tsx`).

- **Add the key:** put `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=...` in `.env.local` (and in the Vercel
  project's environment), then rebuild. Enable the Map Tiles API for the key and restrict it to
  the site's HTTP referrers: a browser key always ships to the browser.
- **Placement:** ReorientationPlugin puts the last room's branch (the map origin) at the map
  anchor with up as +y and north as -z, lowered by `CITY.tiles.groundHeight` (m) so the ground
  meets the showroom floor, then the group is scaled to the model's 1:200. So the rise, the
  markers and the overview stay as they are.
- **Coverage:** Google's coverage list does not show Addis Ababa with 3D buildings as of this
  writing (unconfirmed). Where there are no 3D buildings the same tileset is satellite imagery on
  terrain, which is the brief's fallback, through the same code.
- **Look:** the tiles are daylight photogrammetry; their colour is multiplied toward dusk
  (`CITY.tiles.dusk`), and the scene's fog applies. Tiles fade in (TilesFadePlugin).
- **Attribution:** Google's data credits show bottom right while the city is on screen
  (TilesAttributionOverlay), and "Map data ©Google" replaces the stand-in note under the contact
  section. Google's terms also ask for their logo: put the file Google provides under `public/`
  and set `CITY.tiles.logo`.
- **Per tier:** every tier streams tiles, at a screen-space error of 28 / 18 / 10 px (low /
  medium / high). Draw calls and memory with real tiles are not measured yet (no key here):
  check them at `/?debug` once the key is in.
- **Branch lights:** each branch is a warm, steady light (about 2700 K) with a soft spread, and
  around it 26 small lit windows and lamps scattered within 70 m, so from above it reads as a lit
  place in the dusk rather than a pin.

## Not yet

- Measuring the tiles (draw calls, triangles, memory per tier) and checking the ground height
  against them: needs the key.
- Google's logo file in the attribution (see above).
- Real OSM data for the stand-in model (needs the download above). Only used without a key.
