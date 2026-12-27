'use client';

import { useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import {
  BackSide,
  BoxGeometry,
  Color,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
  type Texture,
  type WebGLRenderTarget,
} from 'three';
import { WORKSHOP } from './config';

const e = WORKSHOP.env;
/** Environment room size (m) and where its bright panels sit (left window, lamp overhead). */
const ROOM = 6;
const WINDOW = { pos: [-2.9, 0.8, -0.4] as const, size: [1.6, 1.2] as const };
const LAMP = { pos: [-0.3, 2.9, 0.4] as const, size: [0.9, 0.9] as const };

function buildEnv(pmrem: PMREMGenerator): WebGLRenderTarget {
  const scene = new Scene();
  const disposables: { dispose: () => void }[] = [];
  const add = (mesh: Mesh) => {
    scene.add(mesh);
    disposables.push(mesh.geometry, mesh.material as MeshBasicMaterial);
  };
  add(
    new Mesh(
      new BoxGeometry(ROOM, ROOM, ROOM),
      new MeshBasicMaterial({ color: e.room, side: BackSide }),
    ),
  );
  const panel = (colour: string, intensity: number) =>
    new MeshBasicMaterial({ color: new Color(colour).multiplyScalar(intensity) });
  const win = new Mesh(new PlaneGeometry(...WINDOW.size), panel(e.window, e.windowIntensity));
  win.position.set(...WINDOW.pos);
  win.rotation.y = Math.PI / 2;
  add(win);
  const lamp = new Mesh(new PlaneGeometry(...LAMP.size), panel(e.lamp, e.lampIntensity));
  lamp.position.set(...LAMP.pos);
  lamp.rotation.x = Math.PI / 2;
  add(lamp);
  const target = pmrem.fromScene(scene, e.blur);
  disposables.forEach((d) => d.dispose());
  return target;
}

/**
 * The workshop's reflection map, for metal materials only (pass as envMap). A per-material map
 * keeps it out of the forest, which owns scene.environment. Built once per renderer, disposed on
 * unmount.
 */
export function useWorkshopEnv(): Texture {
  const gl = useThree((s) => s.gl);
  const target = useMemo(() => {
    const pmrem = new PMREMGenerator(gl);
    const built = buildEnv(pmrem);
    pmrem.dispose();
    return built;
  }, [gl]);
  // Dispose the target, not its texture: a render target's texture frees nothing on its own.
  useEffect(() => () => target.dispose(), [target]);
  return target.texture;
}
