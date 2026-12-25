'use client';

/**
 * The real city: Google Photorealistic 3D Tiles (Map Tiles API) streamed by 3d-tiles-renderer,
 * used only when a key is set (NEXT_PUBLIC_GOOGLE_MAPS_API_KEY, see README.md); without one the
 * stand-in model stays. The tileset is turned so the last room's branch lies at the map anchor,
 * with up as +y, north as -z and the ground at the showroom floor, then shrunk to the model's
 * scale, so the rise, the markers and the overview are the same as over the stand-in. Where
 * Google has no 3D city the same tileset is satellite imagery on terrain.
 *
 * Google's attribution (logo and data providers) shows while the city is on screen, as their
 * terms require (Realism.md).
 */
import { useFrame } from '@react-three/fiber';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { Color, type Material, type Object3D } from 'three';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import {
  GLTFExtensionsPlugin,
  GoogleCloudAuthPlugin,
  ReorientationPlugin,
  TileCompressionPlugin,
  TilesFadePlugin,
} from '3d-tiles-renderer/plugins';
import { TilesAttributionOverlay, TilesPlugin, TilesRenderer } from '3d-tiles-renderer/r3f';
import { rangeProgress } from '@/story/chapters';
import { storyState } from '@/story/storyState';
import { useAppStore } from '@/store/useAppStore';
import { CITY, CITY_TIERS } from './config';
import { CITY_PLAN, GROUND_Y } from './frame';
import { GOOGLE_TILES_KEY } from './tilesKey';

const t = CITY.tiles;
const { frame } = CITY_PLAN;

/** Daylight photogrammetry graded toward the dusk palette (tiles are unlit, so this multiplies
 *  their texture). */
const dusk = new Color(t.dusk);

function gradeTile(scene: Object3D): void {
  scene.traverse((o) => {
    const m = (o as { material?: Material & { color?: Color } }).material;
    if (m?.color) m.color.copy(dusk);
  });
}

export default function GoogleTiles() {
  const tier = useAppStore((s) => s.tier);
  const errorTarget = CITY_TIERS[tier].tilesError;
  const draco = useMemo(() => new DRACOLoader().setDecoderPath(t.dracoPath), []);
  // Constructor arguments, memoised (a new array would rebuild the plugin every render).
  const auth = useMemo(() => [{ apiToken: GOOGLE_TILES_KEY, autoRefreshToken: true }], []);
  const orient = useMemo(
    () => [
      {
        lat: frame.origin.lat * (Math.PI / 180),
        lon: frame.origin.lng * (Math.PI / 180),
        height: t.groundHeight,
        up: '+y' as const,
        recenter: true,
      },
    ],
    [],
  );
  const gltf = useMemo(() => [{ dracoLoader: draco }], [draco]);
  useEffect(
    () => () => {
      draco.dispose();
    },
    [draco],
  );
  const overlay = useRef<HTMLElement | null>(null);
  const onLoadModel = useCallback((e: { scene: Object3D }) => gradeTile(e.scene), []);

  // The attribution shows with the city (the overlay lives outside the story's DOM).
  useFrame(() => {
    const el = overlay.current ?? document.getElementById(t.attributionId);
    overlay.current = el;
    if (!el) return;
    const shown = rangeProgress(storyState.progress, t.attributionShow) > 0 ? '1' : '0';
    if (el.style.opacity !== shown) el.style.opacity = shown;
  });

  return (
    <group
      position={[frame.anchor[0], GROUND_Y, frame.anchor[1]]}
      scale={frame.scale}
      name="google-3d-tiles"
    >
      <TilesRenderer
        url={t.url}
        errorTarget={errorTarget}
        lruCache-maxSize={t.cacheTiles}
        onLoadModel={onLoadModel}
      >
        <TilesPlugin plugin={GoogleCloudAuthPlugin} args={auth} logoUrl={t.logo} />
        <TilesPlugin plugin={ReorientationPlugin} args={orient} />
        <TilesPlugin plugin={GLTFExtensionsPlugin} args={gltf} />
        <TilesPlugin plugin={TileCompressionPlugin} />
        <TilesPlugin plugin={TilesFadePlugin} />
        <TilesAttributionOverlay id={t.attributionId} style={t.attributionStyle} />
      </TilesRenderer>
    </group>
  );
}
