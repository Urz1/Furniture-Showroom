'use client';

import { lazy, Suspense } from 'react';
import { useAppStore } from '@/store/useAppStore';
import { WorldRoot } from '@/three/post/WorldRoot';
import { BranchGlows } from './BranchGlows';
import { CITY, CITY_TIERS } from './config';
import { CityGround, CityImage, CityModel } from './CityMap';
import { hasGoogleTiles } from './tilesKey';

/** The real city (Google Photorealistic 3D Tiles), loaded only when a key is set. */
const GoogleTiles = lazy(() => import('./GoogleTiles'));

/** Dusk light over the model: a blue sky dome with a warm ground bounce, and a low cool key. */
function CityLight() {
  const l = CITY.look;
  const d = l.key.direction;
  return (
    <>
      <hemisphereLight args={[l.sky, l.groundBounce, l.hemi]} />
      <directionalLight
        color={l.key.colour}
        intensity={l.key.intensity}
        position={[d[0], d[1], d[2]]}
      />
    </>
  );
}

/**
 * Scene 6: the city finale. The camera rises out of the last showroom through its ceiling (a soft
 * white-out, StoryRenderer CITY_HANDOVER) into a dusk model of the city, an architectural model
 * with clay-toned buildings, warm street lights along the main roads and every branch glowing at
 * its real lat/lng as warm lights. With a Google Maps key (README.md) the city is the real one,
 * Google Photorealistic 3D Tiles (GoogleTiles.tsx); without one, the model from
 * scripts/generate-map.ts (a stand-in until map data is approved). Low tier without a key: one
 * pre-rendered map image.
 */
export default function CityScene() {
  const tier = useAppStore((s) => s.tier);
  const t = CITY_TIERS[tier];
  return (
    <WorldRoot id="city">
      <CityLight />
      {hasGoogleTiles ? (
        <Suspense fallback={null}>
          <GoogleTiles />
        </Suspense>
      ) : (
        <>
          <CityGround />
          <Suspense fallback={null}>
            {t.model ? <CityModel lights={t.lights} /> : <CityImage />}
          </Suspense>
        </>
      )}
      <BranchGlows />
    </WorldRoot>
  );
}
