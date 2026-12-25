'use client';

import { useFrame } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import {
  Object3D,
  Vector3,
  type DirectionalLight,
  type HemisphereLight,
  type SpotLight,
} from 'three';
import { storyState } from '@/story/storyState';
import { WORKSHOP } from './config';
import { BENCH_TOP_Y, LONG_PIECE_Z, TABLE_TOP_Y } from './layout';

/** Distance (m) from the bench to the window light along its direction. */
const WINDOW_DISTANCE = 4;
const l = WORKSHOP.light;
/** One workshop at a time: light targets live at module level (no per-frame allocation). */
const benchTarget = new Object3D();
benchTarget.position.set(0, BENCH_TOP_Y, WORKSHOP.bench.offsetZ * 0.5);
const windowPos = new Vector3(...l.window.direction)
  .normalize()
  .multiplyScalar(WINDOW_DISTANCE)
  .add(benchTarget.position);
/** The table's floor space, where the second key points. */
const tableTarget = new Object3D();
tableTarget.position.set(WORKSHOP.table.centreX, TABLE_TOP_Y, LONG_PIECE_Z);
const tableKeyPos: [number, number, number] = [
  WORKSHOP.table.centreX + l.tableKey.position[0],
  TABLE_TOP_Y + l.tableKey.position[1],
  LONG_PIECE_Z + l.tableKey.position[2],
];
const smooth = (t: number) => t * t * (3 - 2 * t);

interface Lights {
  key: SpotLight | null;
  tableKey: SpotLight | null;
  win: DirectionalLight | null;
  fill: HemisphereLight | null;
}

/** How much of the bench key and the window remain (1 before the explode, the benchDim shares
 *  after): the bench sinks into shadow so the table is the one lit subject. */
export const benchDim = (share: number) => 1 - (1 - share) * smooth(storyState.beats.explode);

function applyLights(lights: Lights): void {
  // A faint warm bounce while the grain hand-over shows the workshop; full once it is in view.
  const on = l.floor + (1 - l.floor) * smooth(storyState.scenes.grain.workshopLight);
  if (lights.key) lights.key.intensity = l.key.intensity * on * benchDim(l.benchDim.key);
  if (lights.tableKey) lights.tableKey.intensity = l.tableKey.intensity * on;
  if (lights.win) lights.win.intensity = l.window.intensity * on * benchDim(l.benchDim.window);
  if (lights.fill) lights.fill.intensity = l.fillIntensity * on;
}

/**
 * Workshop light: a warm tungsten spot over the bench and soft window light raking across it,
 * both with tight shadow cameras so live shadows exist only around the plank (medium/high tier),
 * plus a dim warm fill.
 */
export function WorkshopLight({ shadows }: { shadows: boolean }) {
  const refs = useRef<Lights>({ key: null, tableKey: null, win: null, fill: null });
  useEffect(() => {
    const win = refs.current.win;
    if (!win) return;
    const cam = win.shadow.camera;
    const e = l.window.shadowExtent;
    cam.left = -e;
    cam.right = e;
    cam.top = e;
    cam.bottom = -e;
    cam.near = 0.5;
    cam.far = WINDOW_DISTANCE * 2;
    cam.updateProjectionMatrix();
  }, []);
  useFrame(() => applyLights(refs.current));
  return (
    <>
      <primitive object={benchTarget} />
      <primitive object={tableTarget} />
      <spotLight
        ref={(s) => {
          refs.current.tableKey = s;
        }}
        color={l.key.colour}
        position={tableKeyPos}
        target={tableTarget}
        intensity={l.tableKey.intensity * l.floor}
        angle={l.tableKey.angle}
        penumbra={l.tableKey.penumbra}
        decay={l.tableKey.decay}
        distance={l.tableKey.distance}
        castShadow={shadows}
        shadow-mapSize-width={l.tableKey.shadowMapSize}
        shadow-mapSize-height={l.tableKey.shadowMapSize}
        shadow-bias={l.tableKey.shadowBias}
        shadow-normalBias={l.tableKey.shadowNormalBias}
        shadow-radius={l.tableKey.shadowRadius}
      />
      <spotLight
        ref={(s) => {
          refs.current.key = s;
        }}
        color={l.key.colour}
        position={l.key.position}
        target={benchTarget}
        intensity={l.key.intensity * l.floor}
        angle={l.key.angle}
        penumbra={l.key.penumbra}
        decay={l.key.decay}
        distance={l.key.distance}
        castShadow={shadows}
        shadow-mapSize-width={l.key.shadowMapSize}
        shadow-mapSize-height={l.key.shadowMapSize}
        shadow-bias={l.key.shadowBias}
        shadow-normalBias={l.key.shadowNormalBias}
        shadow-radius={l.key.shadowRadius}
      />
      <directionalLight
        ref={(d) => {
          refs.current.win = d;
        }}
        color={l.window.colour}
        position={windowPos}
        target={benchTarget}
        intensity={l.window.intensity * l.floor}
        castShadow={shadows}
        shadow-mapSize-width={l.window.shadowMapSize}
        shadow-mapSize-height={l.window.shadowMapSize}
        shadow-bias={l.window.shadowBias}
        shadow-radius={l.window.shadowRadius}
      />
      <hemisphereLight
        ref={(h) => {
          refs.current.fill = h;
        }}
        args={[l.fillSky, l.fillGround, l.fillIntensity * l.floor]}
      />
    </>
  );
}
