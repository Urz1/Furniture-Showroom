'use client';

import { Environment, Lightformer, OrbitControls } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { button, Leva, monitor, useControls } from 'leva';
import { useEffect, useMemo, useRef, type ComponentRef } from 'react';
import { AgXToneMapping, type PerspectiveCamera } from 'three';
import { useAppStore } from '@/store/useAppStore';
import { TIERS, type Tier } from '@/three/quality/tiers';
import {
  DEFAULT_WOOD_PRESET,
  WOOD_PRESETS,
  setWoodUniform,
  useWoodGrain,
  type WoodGrainMaterial,
  type WoodGrainParams,
  type WoodPresetId,
} from '@/three/materials/woodGrain';
import { GpuTimer, gpuStats } from './GpuTimer';
import { LAB, type LabCamera } from './labConfig';

/** Slider ranges for each numeric param: [min, max, step]. */
const RANGES: Partial<Record<keyof WoodGrainParams, [number, number, number]>> = {
  sliceRotation: [0, 1, 0.001],
  sliceOffset: [0, 0.4, 0.001],
  ringDensity: [40, 600, 1],
  taper: [-0.2, 0.2, 0.001],
  wobble: [0, 0.03, 0.0005],
  wobbleFreq: [0.5, 12, 0.1],
  ringNoise: [0, 0.5, 0.005],
  ringNoiseFreq: [5, 200, 1],
  latewoodWidth: [0.05, 0.9, 0.01],
  edgeSoftness: [0, 1, 0.01],
  ringContrast: [0, 2, 0.01],
  yearVariation: [0, 1, 0.01],
  toneVariation: [0, 0.5, 0.005],
  poreStrength: [0, 1, 0.01],
  poreFreq: [300, 6000, 10],
  poreThreshold: [0, 0.95, 0.01],
  ringPorous: [0, 1, 0.01],
  rayStrength: [0, 1, 0.01],
  rayDensity: [20, 800, 1],
  rayWidth: [0.00002, 0.002, 0.00001],
  rayAlong: [2, 300, 1],
  rayFill: [0, 1, 0.01],
  fibreStrength: [0, 0.4, 0.005],
  macroDetail: [0, 1, 0.01],
  oiled: [0, 1, 0.001],
  oilDarken: [0, 2, 0.01],
  oilSaturate: [0, 1, 0.01],
  oilContrast: [0, 2, 0.01],
  roughnessDry: [0.04, 1, 0.01],
  roughnessOiled: [0.04, 1, 0.01],
  oilSpecular: [0, 1, 0.01],
  clearcoatOiled: [0, 1, 0.01],
  clearcoatRoughness: [0, 1, 0.01],
  bumpDepth: [0, 0.0006, 0.000005],
  seed: [0, 100, 0.1],
  knotCount: [0, 4, 1],
  knotStrength: [0, 2, 0.01],
};

type LabWindow = Window & {
  __lab?: {
    setParams: (p: Partial<WoodGrainParams>) => void;
    setCamera: (c: LabCamera) => void;
    frames: number;
  };
};

function paramSchema(preset: WoodGrainParams) {
  return Object.fromEntries(
    (Object.keys(preset) as (keyof WoodGrainParams)[]).map((key) => {
      const value = preset[key];
      const range = RANGES[key];
      if (typeof value === 'string') return [key, { value }];
      return [key, range ? { value, min: range[0], max: range[1], step: range[2] } : { value }];
    }),
  );
}

function CameraRigLab({ camera }: { camera: LabCamera }) {
  const get = useThree((s) => s.get);
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null);
  useEffect(() => {
    const cam = get().camera as PerspectiveCamera;
    const c = LAB.cameras[camera];
    cam.position.set(...c.position);
    cam.fov = c.fov;
    cam.updateProjectionMatrix();
    controls.current?.target.set(...c.target);
    controls.current?.update();
  }, [get, camera]);
  return <OrbitControls ref={controls} makeDefault enableDamping />;
}

function Objects({ material }: { material: WoodGrainMaterial }) {
  return (
    <group>
      <mesh
        position={LAB.disc.position}
        rotation-x={Math.PI / 2}
        material={material}
        castShadow
        receiveShadow
      >
        <cylinderGeometry args={[LAB.disc.radius, LAB.disc.radius, LAB.disc.thickness, 128]} />
      </mesh>
      <mesh position={LAB.sphere.position} material={material} castShadow receiveShadow>
        <sphereGeometry args={[LAB.sphere.radius, 96, 64]} />
      </mesh>
      <mesh
        position={LAB.cube.position}
        rotation-y={0.5}
        material={material}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[LAB.cube.size, LAB.cube.size, LAB.cube.size]} />
      </mesh>
      <mesh
        position={LAB.plank.position}
        rotation-y={Math.PI / 2}
        material={material}
        castShadow
        receiveShadow
      >
        <boxGeometry args={LAB.plank.size} />
      </mesh>
    </group>
  );
}

/** Ping-pong animations written straight into uniforms (no React re-render). */
function Animator({
  material,
  slice,
  oil,
}: {
  material: WoodGrainMaterial;
  slice: boolean;
  oil: boolean;
}) {
  useFrame(({ clock }) => {
    const t = (clock.elapsedTime / LAB.animatePeriod) % 1;
    const tri = 1 - Math.abs(2 * t - 1);
    const eased = tri * tri * (3 - 2 * tri);
    if (slice) setWoodUniform(material, 'uSliceRotation', eased);
    if (oil) setWoodUniform(material, 'uOiled', eased);
  });
  return null;
}

function FrameCounter() {
  useFrame(() => {
    const w = window as LabWindow;
    if (w.__lab) w.__lab.frames += 1;
  });
  return null;
}

function Scene({
  params,
  camera,
  anim,
}: {
  params: WoodGrainParams;
  camera: LabCamera;
  anim: { slice: boolean; oil: boolean };
}) {
  const material = useWoodGrain(params);
  return (
    <>
      <color attach="background" args={[LAB.background]} />
      <Environment resolution={256}>
        <Lightformer
          form="rect"
          intensity={2}
          position={[0, 4, 0]}
          rotation-x={Math.PI / 2}
          scale={[6, 6, 1]}
        />
        <Lightformer
          form="rect"
          intensity={3}
          color="#ffe6c7"
          position={[-4, 1.5, 1]}
          rotation-y={Math.PI / 2}
          scale={[2, 3, 1]}
        />
        <Lightformer
          form="rect"
          intensity={1}
          color="#cfe0ff"
          position={[4, 1, -2]}
          rotation-y={-Math.PI / 2}
          scale={[3, 2, 1]}
        />
      </Environment>
      <directionalLight
        position={LAB.key.position}
        intensity={LAB.key.intensity}
        color={LAB.key.color}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0002}
      />
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[LAB.ground.size, LAB.ground.size]} />
        <meshStandardMaterial color={LAB.ground.color} roughness={0.95} />
      </mesh>
      <Objects material={material} />
      <Animator material={material} slice={anim.slice} oil={anim.oil} />
      <CameraRigLab camera={camera} />
      <GpuTimer />
      <FrameCounter />
    </>
  );
}

export default function WoodLab() {
  const tier = useAppStore((s) => s.tier);
  const setTier = useAppStore((s) => s.setTier);
  const hidePanel = useMemo(() => new URLSearchParams(window.location.search).has('shot'), []);

  const [view, setView] = useControls('Lab', () => ({
    preset: { value: DEFAULT_WOOD_PRESET as string, options: Object.keys(WOOD_PRESETS) },
    camera: { value: 'hero' as string, options: Object.keys(LAB.cameras) },
    tier: { value: tier as string, options: [...TIERS] },
    animateSlice: false,
    animateOil: false,
    gpuFrameMs: monitor(() => gpuStats.frameMs, { graph: false, interval: 200 }),
  }));

  const [params, setParams] = useControls(
    'Wood',
    () => paramSchema(WOOD_PRESETS[view.preset as WoodPresetId] ?? WOOD_PRESETS.wanza),
    [view.preset],
  );

  useControls('Actions', {
    'Log params as TS': button(() => console.info(JSON.stringify(params, null, 2))),
  });

  useEffect(() => {
    if (view.tier !== tier) setTier(view.tier as Tier, 'override');
  }, [view.tier, tier, setTier]);

  useEffect(() => {
    const w = window as LabWindow;
    w.__lab = {
      setParams: (p) => setParams(p as never),
      setCamera: (c) => setView({ camera: c }),
      frames: w.__lab?.frames ?? 0,
    };
  }, [setParams, setView]);

  return (
    <div style={{ position: 'fixed', inset: 0 }}>
      <Leva hidden={hidePanel} collapsed={false} />
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ near: 0.002, far: 50, fov: 40, position: LAB.cameras.hero.position }}
        onCreated={({ gl }) => {
          gl.toneMapping = AgXToneMapping;
        }}
      >
        <Scene
          params={params as unknown as WoodGrainParams}
          camera={view.camera as LabCamera}
          anim={{ slice: view.animateSlice, oil: view.animateOil }}
        />
      </Canvas>
    </div>
  );
}
