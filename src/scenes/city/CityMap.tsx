'use client';

import { useGLTF } from '@react-three/drei';
import { useFrame, useLoader } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import {
  Color,
  FogExp2,
  MeshStandardMaterial,
  SRGBColorSpace,
  type BufferGeometry,
  type Mesh,
  type Points,
  type Texture,
} from 'three';
import { BitmapTextureLoader } from '@/three/loaders/BitmapTextureLoader';
import { queueUpload } from '@/three/loaders/uploadQueue';
import { requestWarmup } from '@/three/post/worlds';
import { CITY } from './config';
import { GROUND_Y, CITY_PLAN } from './frame';
import { createGlowMaterial, updateGlow } from './glowMaterial';
import manifest from './map-manifest.json';
import { metresToMap } from './project';

const { frame } = CITY_PLAN;
const s = CITY.map.scale;
const b = manifest.bounds;
/** The map's extent in the scene: centre (x, z) and size (x, z) in units. */
const [cx, cz] = metresToMap((b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2, frame);
const size: [number, number] = [(b.maxX - b.minX) * s, (b.maxY - b.minY) * s];

/** Meshes in the model (scripts/generate-map.ts) and the colour each one takes. */
const LAYERS = [
  { name: 'buildings', colour: CITY.look.building, vertexColours: true },
  { name: 'roads', colour: CITY.look.road },
  { name: 'mainRoads', colour: CITY.look.mainRoad },
  { name: 'waterways', colour: CITY.look.water },
  { name: 'water', colour: CITY.look.water },
  { name: 'parks', colour: CITY.look.park },
] as const;

/** Depth bias for the ground plane (polygon offset factor and units: pushed away from the camera). */
const GROUND_DEPTH_OFFSET = 4;

function Ground() {
  const m = CITY.map.groundMargin;
  return (
    <mesh rotation-x={-Math.PI / 2} position={[cx, GROUND_Y - CITY.map.groundDrop, cz]}>
      <planeGeometry args={[size[0] + m * 2, size[1] + m * 2]} />
      <meshStandardMaterial
        color={CITY.look.ground}
        roughness={1}
        metalness={0}
        polygonOffset
        polygonOffsetFactor={GROUND_DEPTH_OFFSET}
        polygonOffsetUnits={GROUND_DEPTH_OFFSET}
      />
    </mesh>
  );
}

/** Street lights: the model's points, drawn as warm glows (part of them on lower tiers). */
function StreetLights({ geometry, fraction }: { geometry: BufferGeometry; fraction: number }) {
  const l = CITY.lights;
  const material = useMemo(
    () =>
      createGlowMaterial({
        colour: l.colour,
        size: l.size,
        minSize: l.minSize,
        twinkle: l.twinkle,
        speed: l.twinkleSpeed,
        halo: 0.35,
        dimFloor: l.dimFloor,
      }),
    [l],
  );
  useEffect(() => () => material.dispose(), [material]);
  useFrame(({ clock, scene, gl }) =>
    updateGlow(
      material,
      clock.elapsedTime,
      gl.getPixelRatio(),
      scene.fog instanceof FogExp2 ? scene.fog.density : 0,
      l.intensity,
      fraction,
    ),
  );
  return <points geometry={geometry} material={material} frustumCulled={false} />;
}

/** The 3D model (medium and high tiers). */
export function CityModel({ lights }: { lights: number }) {
  const gltf = useGLTF(CITY.map.model, false, true);
  const materials = useMemo(
    () =>
      LAYERS.map(
        (layer) =>
          new MeshStandardMaterial({
            color: new Color(layer.colour),
            roughness: layer.name === 'buildings' ? CITY.look.buildingRoughness : 1,
            metalness: 0,
            vertexColors: 'vertexColours' in layer,
          }),
      ),
    [],
  );
  useEffect(() => requestWarmup('city'), [gltf]);
  useEffect(
    () => () => {
      materials.forEach((m) => m.dispose());
      for (const node of Object.values(gltf.nodes)) (node as Mesh).geometry?.dispose();
      useGLTF.clear(CITY.map.model);
    },
    [gltf, materials],
  );
  const lightPoints = gltf.nodes.lights as Points | undefined;
  return (
    <group
      position={[frame.anchor[0], GROUND_Y, frame.anchor[1]]}
      scale={[s, s * CITY.map.heightScale, s]}
    >
      {LAYERS.map((layer, i) => {
        const node = gltf.nodes[layer.name] as Mesh | undefined;
        if (!node) return null;
        // Keep the node's transform: Meshopt quantisation stores the positions' scale there.
        return (
          <mesh
            key={layer.name}
            geometry={node.geometry}
            material={materials[i]}
            position={node.position}
            quaternion={node.quaternion}
            scale={node.scale}
          />
        );
      })}
      {lightPoints && (
        <group
          position={lightPoints.position}
          quaternion={lightPoints.quaternion}
          scale={lightPoints.scale}
        >
          <StreetLights geometry={lightPoints.geometry} fraction={lights} />
        </group>
      )}
    </group>
  );
}

/** The map image is colour data, seen at a grazing angle from the low flight. */
function prepareMapTexture(tex: Texture): void {
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = CITY.map.imageAnisotropy;
}

/** The low tier: the pre-rendered top-down map on one plane, lit by the same dusk light. */
export function CityImage() {
  const texture = useLoader(BitmapTextureLoader, CITY.map.image);
  useMemo(() => {
    prepareMapTexture(texture);
    queueUpload(texture);
  }, [texture]);
  useEffect(() => {
    requestWarmup('city');
    return () => texture.dispose();
  }, [texture]);
  return (
    <mesh rotation-x={-Math.PI / 2} position={[cx, GROUND_Y, cz]}>
      <planeGeometry args={size} />
      <meshStandardMaterial map={texture} roughness={1} metalness={0} />
    </mesh>
  );
}

export function CityGround() {
  return <Ground />;
}
