'use client';

/**
 * /lab/realism (dev only): the acceptance check for the shared realism pieces. One filmed
 * sequence, one Gaussian splat and one scanned mesh side by side, drawn by one RealismRenderer:
 * the same AgX curve, LUT, grain, vignette, lens (physical DoF), shutter (motion blur on fast
 * moves) and hand-held drift, and the same real HDRI for the light.
 *
 * Scroll scrubs the clip and orbits both 3D cameras together; scroll fast to see motion blur.
 * ?tier=low|medium|high, ?grade=0 to compare without the shared grade.
 */
import { useGLTF } from '@react-three/drei';
import { Canvas, createPortal, useFrame, useLoader, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AgXToneMapping,
  EquirectangularReflectionMapping,
  PerspectiveCamera,
  Scene,
  Vector3,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { useAppStore } from '@/store/useAppStore';
import { TIER_SETTINGS, isTier } from '@/three/quality/tiers';
import { Handheld } from '@/three/realism/camera/Handheld';
import { applyLens } from '@/three/realism/camera/lens';
import { GRADE } from '@/three/realism/config';
import {
  RealismRenderer,
  realismStats,
  type RealismView,
} from '@/three/realism/post/RealismRenderer';
import { Backplate } from '@/three/realism/sequence/Backplate';
import { FilmedElements } from '@/three/realism/sequence/FilmedElements';
import { Splat } from '@/three/realism/splat/Splat';
import { REALISM_LAB as LAB } from './realismLabConfig';
import styles from './realismLab.module.css';

interface LabWindow extends Window {
  __realismLab?: {
    progress: number;
    splatCount: number;
    meshReady: boolean;
    plateFrame: number;
    frames: number;
    stats: () => { calls: number; triangles: number; passes: number; blur: number[] };
  };
}

const lab = {
  progress: 0,
  splatCount: 0,
  meshReady: false,
  frames: 0,
  calls: 0,
  triangles: 0,
  plateFrame: -1,
};

function scrollProgress(): number {
  const max = document.documentElement.scrollHeight - window.innerHeight;
  return max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
}
const progress = () => lab.progress;

const target = new Vector3(...LAB.camera.target);

/** Both 3D cameras take the same pose: one camera, two subjects. Focus is on the subject. */
function placeCameras(cams: PerspectiveCamera[], p: number): void {
  const c = LAB.camera;
  const a = c.sweep[0] + (c.sweep[1] - c.sweep[0]) * p;
  for (const cam of cams) {
    cam.position.set(Math.sin(a) * c.radius, c.height, Math.cos(a) * c.radius);
    cam.lookAt(target);
    cam.focus = cam.position.distanceTo(target);
  }
}

function makeCamera(): PerspectiveCamera {
  const c = LAB.camera;
  const cam = new PerspectiveCamera(c.fov, 1, c.near, c.far);
  applyLens(cam);
  cam.userData.fStop = c.fStop;
  return cam;
}

function useEnvironment(scenes: Scene[]): void {
  const hdr = useLoader(HDRLoader, LAB.hdri) as Texture;
  useEffect(() => {
    for (const s of scenes) setEnvironment(s, hdr);
  }, [hdr, scenes]);
}

function setEnvironment(scene: Scene, hdr: Texture): void {
  hdr.mapping = EquirectangularReflectionMapping;
  scene.environment = hdr;
  scene.background = hdr;
  scene.backgroundBlurriness = LAB.backgroundBlurriness;
  scene.environmentIntensity = LAB.environmentIntensity;
}

function Stump() {
  const gltf = useGLTF(LAB.mesh, false, true);
  useEffect(() => {
    lab.meshReady = true;
  }, [gltf]);
  return <primitive object={gltf.scene} />;
}

/** One camera curve for the meshes, and the test hooks (window.__realismLab). */
function setupLab(gl: WebGLRenderer): void {
  gl.toneMapping = AgXToneMapping;
  gl.toneMappingExposure = GRADE.exposure;
  (window as LabWindow).__realismLab = {
    get progress() {
      return lab.progress;
    },
    get splatCount() {
      return lab.splatCount;
    },
    get meshReady() {
      return lab.meshReady;
    },
    get plateFrame() {
      return lab.plateFrame;
    },
    get frames() {
      return lab.frames;
    },
    stats: () => ({
      calls: lab.calls,
      triangles: lab.triangles,
      passes: realismStats.passes,
      blur: [...realismStats.blur],
    }),
  };
}

function Lab({
  grade,
  dof,
  blur,
  handheld,
}: {
  grade: boolean;
  dof: boolean;
  blur: boolean;
  handheld: boolean;
}) {
  const gl = useThree((s) => s.gl);
  const scenes = useMemo(() => [new Scene(), new Scene(), new Scene()], []);
  const cams = useMemo(() => [makeCamera(), makeCamera(), makeCamera()], []);
  useEnvironment(useMemo(() => [scenes[1]!, scenes[2]!], [scenes]));

  const views = useMemo<RealismView[]>(
    () =>
      scenes.map((scene, i) => ({ scene, camera: cams[i]!, rect: [i / 3, 0, 1 / 3, 1] as const })),
    [scenes, cams],
  );

  useEffect(() => setupLab(gl), [gl]);

  // The rig: scroll -> pose (priority 0, before hand-held drift and the renderer).
  useFrame(() => {
    lab.progress = scrollProgress();
    placeCameras([cams[1]!, cams[2]!], lab.progress);
    lab.frames += 1;
  });
  // After the renderer: read what this frame cost.
  useFrame(() => {
    lab.calls = gl.info.render.calls;
    lab.triangles = gl.info.render.triangles;
  }, 2);

  const panelAspect = () => {
    const c = gl.domElement;
    return c.width / 3 / c.height;
  };

  return (
    <>
      {createPortal(
        <Backplate
          id={LAB.sequence}
          progress={progress}
          viewAspect={panelAspect}
          onShow={(i) => (lab.plateFrame = i)}
        />,
        scenes[0]!,
      )}
      {createPortal(
        <>
          <Splat id={LAB.splat} onLoad={({ count }) => (lab.splatCount = count)} />
          <FilmedElements
            id={LAB.element}
            layers={LAB.dust}
            progress={progress}
            scrollFrames={60}
          />
        </>,
        scenes[1]!,
      )}
      {createPortal(
        <>
          <Stump />
          <FilmedElements
            id={LAB.element}
            layers={LAB.dust}
            progress={progress}
            scrollFrames={60}
          />
        </>,
        scenes[2]!,
      )}
      {handheld && <Handheld camera={cams[1]} />}
      {handheld && <Handheld camera={cams[2]} />}
      <RealismRenderer views={views} grade={grade} dof={dof} motionBlur={blur} />
    </>
  );
}

function Stats() {
  const ref = useRef<HTMLPreElement>(null);
  useEffect(() => {
    let last = performance.now();
    let frames = lab.frames;
    const id = window.setInterval(() => {
      const now = performance.now();
      const fps = ((lab.frames - frames) * 1000) / (now - last);
      last = now;
      frames = lab.frames;
      if (ref.current) {
        ref.current.textContent =
          `fps ${fps.toFixed(0)}  draw calls ${lab.calls}  triangles ${lab.triangles}  ` +
          `passes ${realismStats.passes}  splats ${lab.splatCount.toLocaleString('en')}`;
      }
    }, 500);
    return () => window.clearInterval(id);
  }, []);
  return <pre ref={ref} className={styles.stats} data-testid="realism-stats" />;
}

export default function RealismLab() {
  const tier = useAppStore((s) => s.tier);
  const setTier = useAppStore((s) => s.setTier);
  // Client-only component (ssr: false), so the URL is there on first render.
  const [toggles, setToggles] = useState(() => ({
    grade: new URLSearchParams(window.location.search).get('grade') !== '0',
    dof: true,
    blur: true,
    handheld: true,
  }));

  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get('tier');
    if (isTier(t)) setTier(t, 'override');
  }, [setTier]);

  const flip = (k: keyof typeof toggles) => setToggles((s) => ({ ...s, [k]: !s[k] }));

  return (
    <div className={styles.lab} style={{ height: `${LAB.scrollHeights * 100}vh` }}>
      <div className={styles.stage}>
        <Canvas
          dpr={TIER_SETTINGS[tier].dpr}
          gl={{ antialias: false }}
          camera={{ position: [0, 0, 5] }}
          frameloop="always"
        >
          <Lab {...toggles} />
        </Canvas>
        <ol className={styles.panels}>
          {LAB.panels.map((p) => (
            <li key={p.id} data-panel={p.id}>
              <strong>{p.title}</strong>
              <span>{p.detail}</span>
              <small>{p.credit}</small>
            </li>
          ))}
        </ol>
        <div className={styles.bar}>
          {(['grade', 'dof', 'blur', 'handheld'] as const).map((k) => (
            <button key={k} type="button" aria-pressed={toggles[k]} onClick={() => flip(k)}>
              {{ grade: 'Grade', dof: 'Lens DoF', blur: 'Motion blur', handheld: 'Hand-held' }[k]}
            </button>
          ))}
          <span>tier {tier}</span>
          <Stats />
        </div>
      </div>
    </div>
  );
}
