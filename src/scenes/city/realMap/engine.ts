/**
 * The real map engine: MapLibre GL over OpenFreeMap tiles in our dusk style. A lazy chunk
 * (imported by src/ui/RealMap.tsx from REAL_MAP.timing.preloadFrom on), so MapLibre never
 * weighs on the first load.
 *
 * Scroll steers the camera (flight.ts) until the overview; from REAL_MAP.timing.interactiveFrom
 * the map is the visitor's: drag to pan, pinch or Ctrl/⌘ + scroll to zoom (cooperative gestures,
 * so a plain scroll still scrolls the page), right-drag or two fingers to tilt and turn, the
 * zoom and compass buttons. Moving it hands the camera to the visitor until they scroll back
 * into the flight. The showroom positions go to src/store/cityMarkers.ts for the HTML buttons.
 */
import * as maplibregl from 'maplibre-gl';
import type { Map as MapLibreMap } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { MappedBranch } from '@/content/branches';
import { rangeProgress } from '@/story/chapters';
import { CITY } from '@/scenes/city/config';
import { cityScreen, MAX_CITY_MARKERS } from '@/store/cityMarkers';
import { realMap } from '@/store/realMap';
import type { Tier } from '@/three/quality/tiers';
import { REAL_MAP } from './config';
import {
  boundsOf,
  overviewBearing,
  flightCamera,
  mapOpacity,
  type MapCamera,
  type Overview,
} from './flight';
import { realMapStyle } from './style';

// MapLibre runs tile parsing in a module worker shipped as its own file; point it at the copy the
// bundler emits (an asset URL), since it cannot find it next to the bundled chunk.
maplibregl.setWorkerUrl(new URL('maplibre-gl/dist/maplibre-gl-worker.mjs', import.meta.url).href);

export interface RealMapController {
  /** Steer the map from the story progress (call every frame while it is on screen). */
  update(progress: number): void;
  destroy(): void;
}

const HANDLERS = [
  'dragPan',
  'scrollZoom',
  'boxZoom',
  'dragRotate',
  'keyboard',
  'doubleClickZoom',
  'touchZoomRotate',
  'touchPitch',
] as const;

export function createRealMap(
  container: HTMLElement,
  {
    tier,
    branches,
    reducedMotion,
    labels,
  }: {
    tier: Tier;
    branches: readonly MappedBranch[];
    reducedMotion: boolean;
    labels: { region: string };
  },
): RealMapController {
  const t = REAL_MAP.tiers[tier];
  const start = branches[0]!.coordinates;
  const points = branches.map((b) => b.coordinates);
  const box = boundsOf(points);
  const map: MapLibreMap = new maplibregl.Map({
    container,
    style: realMapStyle(t.buildings),
    center: [start.lng, start.lat],
    zoom: REAL_MAP.stops[0].zoom as number,
    pitch: 0,
    bearing: REAL_MAP.stops[0].bearing as number,
    minZoom: REAL_MAP.minZoom,
    maxZoom: REAL_MAP.maxZoom,
    maxPitch: REAL_MAP.maxPitch,
    maxBounds: REAL_MAP.bounds,
    pixelRatio: Math.min(window.devicePixelRatio || 1, t.pixelRatio),
    cooperativeGestures: true,
    attributionControl: { compact: true },
    reduceMotion: reducedMotion,
    fadeDuration: 200,
  });
  map.getCanvas().setAttribute('aria-label', labels.region);
  map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');

  let interactive = true;
  const setInteractive = (on: boolean) => {
    if (on === interactive) return;
    interactive = on;
    for (const h of HANDLERS) {
      if (on) map[h].enable();
      else map[h].disable();
    }
    container.toggleAttribute('data-interactive', on);
  };
  setInteractive(false);

  // The overview fitted to this screen; refitted on resize.
  const overview: Overview = { lng: start.lng, lat: start.lat, zoom: 13, bearing: 0 };
  const fit = () => {
    try {
      fitOverview();
    } catch {
      // No size yet: the next resize fits it.
    }
  };
  const fitOverview = () => {
    const w = container.clientWidth;
    const h = container.clientHeight;
    // No size yet: keep the last good overview.
    if (w === 0 || h === 0) return;
    const pad = w < REAL_MAP.phoneWidth ? REAL_MAP.overviewPaddingPhone : REAL_MAP.overviewPadding;
    const share = REAL_MAP.overviewPaddingMaxShare;
    const top = Math.min(pad.top, h * share.y);
    const bottom = Math.min(pad.bottom, h * share.y);
    const left = Math.min(pad.left, w * share.x);
    const right = Math.min(pad.right, w * share.x);
    const bearing = overviewBearing(
      points,
      h > w * REAL_MAP.portraitRatio,
      REAL_MAP.stops[0].bearing as number,
    );
    const pitch = REAL_MAP.stops[REAL_MAP.stops.length - 1]!.pitch;
    // A flat first guess…
    const cam = map.cameraForBounds(box, {
      bearing,
      padding: { top, bottom, left, right },
      maxZoom: REAL_MAP.overviewMaxZoom,
    });
    if (!cam?.center || cam.zoom === undefined) return;
    let centre = maplibregl.LngLat.convert(cam.center);
    let zoom = cam.zoom;
    // …then refined through the real, tilted overview camera: project the showrooms, scale and
    // shift until their screen box fills the padded area (the tilt shrinks the far side).
    const was = {
      center: map.getCenter(),
      zoom: map.getZoom(),
      pitch: map.getPitch(),
      bearing: map.getBearing(),
    };
    const areaX = (left + w - right) / 2;
    const areaY = (top + h - bottom) / 2;
    for (let n = 0; n < REAL_MAP.overviewFitSteps; n++) {
      map.jumpTo({ center: centre, zoom, pitch, bearing });
      let x0 = Infinity;
      let y0 = Infinity;
      let x1 = -Infinity;
      let y1 = -Infinity;
      for (const p of points) {
        const s = map.project([p.lng, p.lat]);
        x0 = Math.min(x0, s.x);
        y0 = Math.min(y0, s.y);
        x1 = Math.max(x1, s.x);
        y1 = Math.max(y1, s.y);
      }
      const scale = Math.min(
        (w - left - right) / Math.max(x1 - x0, 1),
        (h - top - bottom) / Math.max(y1 - y0, 1),
      );
      // Shift: the box centre moves to the padded area's centre.
      centre = map.unproject([w / 2 + (x0 + x1) / 2 - areaX, h / 2 + (y0 + y1) / 2 - areaY]);
      zoom = Math.min(zoom + Math.log2(scale), REAL_MAP.overviewMaxZoom);
    }
    map.jumpTo(was);
    if (!Number.isFinite(centre.lng) || !Number.isFinite(centre.lat) || !Number.isFinite(zoom))
      return;
    overview.lng = centre.lng;
    overview.lat = centre.lat;
    overview.zoom = zoom;
    overview.bearing = bearing;
  };

  // The visitor took the camera (a real input event, not our jumpTo).
  map.on('movestart', (e) => {
    if ((e as { originalEvent?: Event }).originalEvent) realMap.userControlled = true;
  });

  // Showroom positions on screen, for the HTML buttons (src/ui/CityMarkers.tsx).
  let progress = 0;
  const writeScreen = () => {
    if (realMap.opacity < 0.5) return;
    const w = container.clientWidth;
    const h = container.clientHeight;
    const n = Math.min(branches.length, MAX_CITY_MARKERS);
    cityScreen.count = n;
    cityScreen.opacity = rangeProgress(progress, CITY.markers.show) * realMap.opacity;
    for (let i = 0; i < n; i++) {
      const c = branches[i]!.coordinates;
      const p = map.project([c.lng, c.lat]);
      cityScreen.x[i] = p.x;
      cityScreen.y[i] = p.y;
      cityScreen.onScreen[i] = p.x >= 0 && p.x <= w && p.y >= 0 && p.y <= h ? 1 : 0;
    }
    cityScreen.version += 1;
  };
  map.on('move', writeScreen);

  map.on('load', () => {
    fit();
    // On phones (and phones on their side) the open credit would run over the closing line: it starts folded to its ⓘ
    // button (one tap opens it; the contact section credits the map in full as well).
    if (
      container.clientWidth < REAL_MAP.phoneWidth ||
      container.clientHeight < REAL_MAP.shortHeight
    )
      container
        .querySelector('.maplibregl-ctrl-attrib')
        ?.classList.remove('maplibregl-compact-show');
    // A soft warm glow under each showroom's button, drawn in the map so it tilts with it.
    map.addSource('showrooms', {
      type: 'geojson',
      data: {
        type: 'FeatureCollection',
        features: branches.map((b) => ({
          type: 'Feature',
          properties: { slug: b.slug },
          geometry: { type: 'Point', coordinates: [b.coordinates.lng, b.coordinates.lat] },
        })),
      },
    });
    const p = REAL_MAP.pin;
    map.addLayer({
      id: 'showroom-halo',
      type: 'circle',
      source: 'showrooms',
      paint: {
        'circle-color': p.colour,
        'circle-radius': p.halo,
        'circle-blur': 1,
        'circle-opacity': 0.55,
        'circle-pitch-alignment': 'map',
      },
    });
    map.addLayer({
      id: 'showroom-core',
      type: 'circle',
      source: 'showrooms',
      paint: { 'circle-color': p.colour, 'circle-radius': p.core, 'circle-blur': 0.4 },
    });
  });
  map.once('idle', () => {
    realMap.ready = true;
  });
  map.on('resize', fit);

  const cam: MapCamera = { lng: 0, lat: 0, zoom: 0, pitch: 0, bearing: 0 };
  const jump = { center: [0, 0] as [number, number], zoom: 0, pitch: 0, bearing: 0 };

  return {
    update(p) {
      progress = p;
      const open = p >= REAL_MAP.timing.interactiveFrom;
      if (!open) realMap.userControlled = false;
      setInteractive(open);
      if (!realMap.userControlled) {
        // Reduced motion: no flight, the overview fades in (CLAUDE.md).
        flightCamera(reducedMotion ? 1 : p, start, overview, cam);
        jump.center[0] = cam.lng;
        jump.center[1] = cam.lat;
        jump.zoom = cam.zoom;
        jump.pitch = cam.pitch;
        jump.bearing = cam.bearing;
        if (Number.isFinite(cam.lng + cam.lat + cam.zoom) && container.clientWidth > 0)
          map.jumpTo(jump);
      }
      writeScreen();
    },
    destroy() {
      map.remove();
      realMap.ready = false;
      realMap.userControlled = false;
    },
  };
}

export { mapOpacity };
