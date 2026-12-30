'use client';

/**
 * A showroom room as a real place: the room's 360 photo (Poly Haven, CC0) ground-projected on a
 * dome around the spot it was taken from, the same photo's HDR as the room's reflections and
 * image-based light, one window light along the photo's brightest direction (measured by
 * scripts/build-showroom.ts) that casts the pieces' shadows, and a shadow catcher on the photo's
 * floor so those shadows land on it. Display-referred like the workshop set: the renderer's AgX
 * curve is baked into the backdrop by the build.
 */
import { useThree } from '@react-three/fiber';
import { useEffect, useMemo, useState } from 'react';
import {
  Color,
  EquirectangularReflectionMapping,
  LinearFilter,
  Object3D,
  SRGBColorSpace,
  ShadowMaterial,
  Vector3,
  type Texture,
  type WebGLRenderTarget,
} from 'three';
import { GroundedSkybox } from 'three/examples/jsm/objects/GroundedSkybox.js';
import { BitmapTextureLoader } from '@/three/loaders/BitmapTextureLoader';
import { loadHDR } from '@/three/loaders/loadHDR';
import { queueGpuWork, uploadAsync } from '@/three/loaders/uploadQueue';
import { useAppStore } from '@/store/useAppStore';
import { SHOWROOM } from './config';
import { FLOOR_Y, type RoomPlan } from './layout';
import manifest from './rooms-manifest.json';
import { equirectPmremSize, pmremFor } from '@/three/pmrem';

const ph = SHOWROOM.photo;
const sun = SHOWROOM.light.sun;

type ManifestRoom = (typeof manifest.rooms)[keyof typeof manifest.rooms];

/** The built files for a room (by its theme). */
export function roomFiles(room: RoomPlan): ManifestRoom {
  const files = (manifest.rooms as Record<string, ManifestRoom>)[room.set.theme];
  if (!files)
    throw new Error(`No built photo for the ${room.set.theme} room: npm run assets:showroom`);
  return files;
}

/** Loads a room's backdrop for the tier and its light (PMREM). Disposed on unmount. */
export function useRoomPhoto(room: RoomPlan): { map: Texture; env: Texture } | null {
  const tier = useAppStore((s) => s.tier);
  const gl = useThree((s) => s.gl);
  const [maps, setMaps] = useState<{ map: Texture; env: Texture } | null>(null);
  useEffect(() => {
    const files = roomFiles(room);
    let alive = true;
    let map: Texture | null = null;
    let env: WebGLRenderTarget | null = null;
    let cancelJob: (() => void) | null = null;
    let loadedMap: Texture | null = null;
    Promise.all([new BitmapTextureLoader().loadAsync(files.set[tier]), loadHDR(files.light)]).then(
      ([m, hdr]) => {
        loadedMap = m;
        if (!alive) {
          m.dispose();
          hdr.dispose();
          return;
        }
        m.colorSpace = SRGBColorSpace;
        m.minFilter = LinearFilter;
        m.generateMipmaps = false;
        hdr.mapping = EquirectangularReflectionMapping;
        // The room light (PMREM) is GPU work: one room per frame, never all four in one frame.
        cancelJob = queueGpuWork(() => {
          cancelJob = null;
          // Keep the render target: its texture's own dispose() frees nothing (three only frees
          // render-target textures through the target), so a remount leaked a light map each time.
          env = pmremFor(gl, equirectPmremSize(hdr.image.width)).fromEquirectangular(hdr);
          hdr.dispose();
          map = m;
          const light = env.texture;
          void uploadAsync(m).then(() => {
            if (alive) setMaps({ map: m, env: light });
          });
        });
      },
    );
    return () => {
      alive = false;
      cancelJob?.();
      if (!map) loadedMap?.dispose();
      map?.dispose();
      env?.dispose();
      setMaps(null);
    };
  }, [room, tier, gl]);
  return maps;
}

/** The window light's direction (toward the light) for a room, kept at least `minHeight` up so
 *  its shadows stay under the pieces. */
function windowDirection(room: RoomPlan): Vector3 {
  const [x, y, z] = roomFiles(room).window;
  const d = new Vector3(x, Math.max(y!, ph.sunMinHeight), z).normalize();
  return d;
}

export function RoomPhoto({
  room,
  map,
  shadows,
  shadowMapSize,
}: {
  room: RoomPlan;
  map: Texture;
  shadows: boolean;
  shadowMapSize: number;
}) {
  const photo = room.photo;
  const sky = useMemo(() => {
    const m = new GroundedSkybox(map, photo.height, photo.radius);
    const mat = m.material as { toneMapped: boolean; color: Color };
    // Display-referred: the renderer's AgX curve is baked into the photo already.
    mat.toneMapped = false;
    m.position.set(room.photoCentre[0], FLOOR_Y + photo.height, room.photoCentre[2]);
    m.renderOrder = -1;
    m.frustumCulled = false;
    return m;
  }, [map, photo, room]);
  useEffect(
    () => () => {
      sky.geometry.dispose();
      (sky.material as { dispose(): void }).dispose();
    },
    [sky],
  );

  const light = useMemo(() => {
    const b = room.bounds;
    const target = new Object3D();
    target.position.set((b.x0 + b.x1) / 2, FLOOR_Y, (b.z0 + b.z1) / 2);
    const position = target.position.clone().addScaledVector(windowDirection(room), ph.sunDistance);
    // The shadow box covers the room's floor plan.
    const extent = Math.hypot(b.x1 - b.x0, b.z1 - b.z0) / 2 + ph.shadowMargin;
    return { target, position, extent };
  }, [room]);
  const catcher = useMemo(
    () => new ShadowMaterial({ opacity: ph.shadowOpacity, depthWrite: false }),
    [],
  );
  useEffect(() => () => catcher.dispose(), [catcher]);
  const b = room.bounds;
  const e = light.extent;

  return (
    <>
      <primitive object={sky} />
      <primitive object={light.target} />
      <directionalLight
        color={photo.sun.colour}
        intensity={photo.sun.intensity}
        position={light.position}
        target={light.target}
        castShadow={shadows}
        shadow-mapSize-width={shadowMapSize}
        shadow-mapSize-height={shadowMapSize}
        shadow-bias={sun.shadowBias}
        shadow-normalBias={sun.shadowNormalBias}
        shadow-radius={sun.shadowRadius}
        shadow-camera-left={-e}
        shadow-camera-right={e}
        shadow-camera-top={e}
        shadow-camera-bottom={-e}
        shadow-camera-near={ph.sunDistance - e * 2}
        shadow-camera-far={ph.sunDistance + e * 2}
      />
      {shadows && (
        <mesh
          position={[(b.x0 + b.x1) / 2, FLOOR_Y + 0.001, (b.z0 + b.z1) / 2]}
          rotation-x={-Math.PI / 2}
          material={catcher}
          receiveShadow
        >
          <planeGeometry args={[b.x1 - b.x0, b.z1 - b.z0]} />
        </mesh>
      )}
    </>
  );
}
