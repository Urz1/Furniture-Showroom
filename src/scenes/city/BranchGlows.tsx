'use client';

import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { BufferGeometry, Float32BufferAttribute, FogExp2, Vector3, type Camera } from 'three';
import { rangeProgress } from '@/story/chapters';
import { storyState } from '@/story/storyState';
import { cityScreen, MAX_CITY_MARKERS } from '@/store/cityMarkers';
import { realMap } from '@/store/realMap';
import { CITY } from './config';
import { CITY_PLAN } from './frame';
import { createGlowMaterial, updateGlow } from './glowMaterial';

const m = CITY.markers;
const cl = m.cluster;
const scratch = new Vector3();
/** Marker points, lifted off the ground so roofs never cut them. */
const points = CITY_PLAN.markers
  .slice(0, MAX_CITY_MARKERS)
  .map((k) => new Vector3(k.p[0], k.p[1] + m.lift, k.p[2]));

/** A stable 0..1 hash (the scatter is the same on every load). */
const hash = (i: number, salt: number) => {
  const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
  return x - Math.floor(x);
};

/** The lit street around each branch: small points scattered on the ground around its light,
 *  denser near it (positions x, y, z). */
function clusterPositions(): number[] {
  const out: number[] = [];
  const r = cl.radiusMetres * CITY.map.scale;
  points.forEach((p, b) => {
    for (let i = 0; i < cl.count; i++) {
      const k = b * 1000 + i;
      const a = hash(k, 1) * Math.PI * 2;
      const d = r * Math.sqrt(hash(k, 2)) * (0.25 + 0.75 * hash(k, 3));
      out.push(p.x + Math.cos(a) * d, p.y - m.lift * 0.5, p.z + Math.sin(a) * d);
    }
  });
  return out;
}

/** Projects the markers to the screen for the HTML buttons (allocates nothing). */
function writeScreen(camera: Camera, width: number, height: number, opacity: number): void {
  cityScreen.count = points.length;
  cityScreen.opacity = opacity;
  for (let i = 0; i < points.length; i++) {
    scratch.copy(points[i]!).project(camera);
    const on = scratch.z < 1 && Math.abs(scratch.x) <= 1 && Math.abs(scratch.y) <= 1;
    cityScreen.onScreen[i] = on ? 1 : 0;
    cityScreen.x[i] = (scratch.x * 0.5 + 0.5) * width;
    cityScreen.y[i] = (0.5 - scratch.y * 0.5) * height;
  }
  cityScreen.version += 1;
}

function clearScreen(): void {
  cityScreen.opacity = 0;
  cityScreen.count = 0;
  cityScreen.version += 1;
}

/**
 * The branches as warm lights at their real lat/lng (frame.ts): a steady core with a soft spread,
 * and around it the small lit windows and lamps of its street, so from above each branch reads as
 * a lit place in the dusk, not a pin. Each frame it
 * also writes where they are on screen for the HTML markers (src/store/cityMarkers.ts). The last
 * room's branch lies exactly under the room: as the camera rises, that room becomes its glow.
 */
export function BranchGlows() {
  const geometry = useMemo(() => {
    const g = new BufferGeometry();
    g.setAttribute(
      'position',
      new Float32BufferAttribute(
        points.flatMap((p) => p.toArray()),
        3,
      ),
    );
    return g;
  }, []);
  const material = useMemo(
    () =>
      createGlowMaterial({
        colour: m.colour,
        size: m.size,
        minSize: m.minSize,
        twinkle: m.pulse,
        speed: (Math.PI * 2) / m.pulsePeriod,
        halo: m.halo,
        // Way-finding: a branch never dims with distance.
        dimFloor: 1,
        overlay: true,
      }),
    [],
  );
  const cluster = useMemo(() => {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(clusterPositions(), 3));
    const mat = createGlowMaterial({
      colour: cl.colour,
      size: cl.size,
      minSize: cl.minSize,
      twinkle: cl.twinkle,
      speed: cl.speed,
      halo: cl.halo,
      dimFloor: 0.6,
      overlay: true,
    });
    return { geometry: g, material: mat };
  }, []);
  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
      cluster.geometry.dispose();
      cluster.material.dispose();
      clearScreen();
    },
    [geometry, material, cluster],
  );

  useFrame(({ clock, camera, size, scene, gl }) => {
    const shown = rangeProgress(storyState.progress, m.show);
    // The last room's glow is there from the ceiling on; the others fade in with the labels.
    const glow = Math.max(shown, rangeProgress(storyState.progress, CITY.rise.glow));
    const fog = scene.fog instanceof FogExp2 ? scene.fog.density * m.fog : 0;
    updateGlow(material, clock.elapsedTime, gl.getPixelRatio(), fog, glow);
    updateGlow(cluster.material, clock.elapsedTime, gl.getPixelRatio(), fog, glow);
    // Once the real map is over the canvas, it places the buttons (src/ui/RealMap.tsx).
    if (realMap.opacity < 0.5) writeScreen(camera, size.width, size.height, shown);
  });

  return (
    <>
      <points
        geometry={cluster.geometry}
        material={cluster.material}
        frustumCulled={false}
        renderOrder={9}
      />
      <points geometry={geometry} material={material} frustumCulled={false} renderOrder={10} />
    </>
  );
}
