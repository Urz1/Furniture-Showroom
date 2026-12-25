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
} from 'three';
import { SHOWROOM } from './config';

const e = SHOWROOM.light.env;
const w = SHOWROOM.windows;
/** Environment room (m): the size of the real room, its tall windows on the -x side. */
const ROOM = [6.8, 3.3, 7.3] as const;

function buildEnv(pmrem: PMREMGenerator): Texture {
  const scene = new Scene();
  const disposables: { dispose: () => void }[] = [];
  const add = (mesh: Mesh) => {
    scene.add(mesh);
    disposables.push(mesh.geometry, mesh.material as MeshBasicMaterial);
  };
  add(new Mesh(new BoxGeometry(...ROOM), new MeshBasicMaterial({ color: e.room, side: BackSide })));
  const glow = new Color(e.window).multiplyScalar(e.windowIntensity);
  const pitch = w.width + w.gap;
  for (let i = 0; i < w.count; i++) {
    const pane = new Mesh(
      new PlaneGeometry(w.width, w.height),
      new MeshBasicMaterial({ color: glow }),
    );
    pane.position.set(
      -ROOM[0] / 2 + 0.01,
      w.sill + w.height / 2 - ROOM[1] / 2,
      (i - (w.count - 1) / 2) * pitch,
    );
    pane.rotation.y = Math.PI / 2;
    add(pane);
  }
  const target = pmrem.fromScene(scene, e.blur);
  disposables.forEach((d) => d.dispose());
  return target.texture;
}

/**
 * The showroom's reflections: a bright plaster room with three tall windows (procedural, no HDRI
 * download). Registered as the showroom world's environment, so it lights only the showroom's
 * passes (the oiled table's clearcoat picks up the windows). Built once, disposed on unmount.
 */
export function useShowroomEnv(): Texture {
  const gl = useThree((s) => s.gl);
  const env = useMemo(() => {
    const pmrem = new PMREMGenerator(gl);
    const texture = buildEnv(pmrem);
    pmrem.dispose();
    return texture;
  }, [gl]);
  useEffect(() => () => env.dispose(), [env]);
  return env;
}
