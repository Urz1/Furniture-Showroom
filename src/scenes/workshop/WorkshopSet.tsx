'use client';

/**
 * The workshop set: a real carpentry shop photographed in 360 (Poly Haven carpentry_shop_02),
 * projected onto a floor and a dome around the bench, plus the same photo as the workshop's
 * reflections and image-based light, a shadow catcher on its floor and soft contact shadows where
 * wood meets the bench or the floor. Built by scripts/build-workshop-set.ts.
 */
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useState } from 'react';
import {
  Color,
  EquirectangularReflectionMapping,
  LinearFilter,
  Mesh,
  PlaneGeometry,
  SRGBColorSpace,
  ShaderMaterial,
  ShadowMaterial,
  type Texture,
  type WebGLRenderTarget,
} from 'three';
import { BitmapTextureLoader } from '@/three/loaders/BitmapTextureLoader';
import { loadHDR } from '@/three/loaders/loadHDR';
import { queueGpuWork, uploadAsync } from '@/three/loaders/uploadQueue';
import { GroundedSkybox } from 'three/examples/jsm/objects/GroundedSkybox.js';
import { useAppStore } from '@/store/useAppStore';
import { storyState } from '@/story/storyState';
import { noiseGlsl } from '@/three/materials/woodGrain/glsl/noise.glsl';
import { setWorldEnvironment, worlds } from '@/three/post/worlds';
import { WORKSHOP } from './config';
import { BENCH_LEGS, BENCH_TOP_Y, CUT_Z, FLOOR_Y, PLANK_Z0, PLANK_Z1 } from './layout';
import { plankDropOffset } from './motion';
import { TABLE_PARTS } from './table';
import { benchDim } from './WorkshopLight';
import { equirectPmremSize, pmremFor } from '@/three/pmrem';

const s = WORKSHOP.set;
const c = WORKSHOP.contacts;
const smooth = (t: number) => t * t * (3 - 2 * t);
/** 0 behind the grain hand-over, 1 once the workshop is in view. */
const shown = () => smooth(storyState.scenes.grain.workshopLight);
/** 0..1: how settled the hero table is (its legs reach the floor as the joints lock). */
const assembled = () => smooth(storyState.beats.lockJoints);

/** Soft dark blob (radial falloff): the stand-in for baked ambient occlusion. */
function contactMaterial(opacity: number): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uOpacity: { value: opacity }, uColour: { value: new Color('#0b0705') } },
    vertexShader:
      'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 uColour; uniform float uOpacity; varying vec2 vUv;
void main(){
  vec2 d = abs(vUv - 0.5) * 2.0;
  // Rounded-rectangle falloff: dark under the footprint, soft at its edge.
  float r = length(max(d - 0.55, 0.0)) / 0.45;
  float a = 1.0 - smoothstep(0.0, 1.0, r);
  gl_FragColor = vec4(uColour, a * a * uOpacity);
}`,
  });
}

/**
 * The shop's own floor (a square reprojected from the photo, scripts/build-workshop-set.ts) laid
 * over the dome's floor, so no projected bench smears under ours. Display-referred like the dome.
 * Two real samples of it, one turned and scaled, are mixed by a slow noise so it never reads as
 * tiles.
 */
function floorMaterial(map: Texture): ShaderMaterial {
  return new ShaderMaterial({
    toneMapped: false,
    uniforms: {
      tFloor: { value: map },
      uMetres: { value: s.floor.metres },
      uExposure: { value: s.exposure.hidden },
    },
    vertexShader: `varying vec2 vXZ;
void main(){ vXZ = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform sampler2D tFloor; uniform float uMetres; uniform float uExposure; varying vec2 vXZ;
${noiseGlsl}
vec2 mirror(vec2 uv) { return 1.0 - abs(1.0 - mod(uv, 2.0)); }
void main(){
  vec2 uv = vXZ / uMetres;
  vec2 r = mat2(0.6, -0.8, 0.8, 0.6) * uv * 0.73 + vec2(0.37, 0.61);
  vec3 a = texture2D(tFloor, mirror(uv)).rgb;
  vec3 b = texture2D(tFloor, mirror(r)).rgb;
  float m = smoothstep(-0.35, 0.35, wg_snoise(vec3(vXZ * 0.45, 3.1)));
  // The textures are sRGB: mix and scale in linear, then write out as the dome does.
  gl_FragColor = vec4(mix(a, b, m) * uExposure, 1.0);
  #include <colorspace_fragment>
}`,
  });
}

const TABLE_LEGS = TABLE_PARTS.filter((p) => p.kind === 'leg');

interface Driven {
  longMat: ShaderMaterial;
  offcutMat: ShaderMaterial;
  tableMat: ShaderMaterial;
}

function apply(sky: GroundedSkybox | null, floor: ShaderMaterial | null, d: Driven): void {
  const on = shown();
  const k = (s.exposure.hidden + (s.exposure.shown - s.exposure.hidden) * on) * benchDim(s.dim);
  if (sky) (sky.material as { color: Color }).color.setScalar(k);
  if (floor) floor.uniforms.uExposure!.value = k;
  worlds.workshop.environmentIntensity = s.envIntensity * on;
  // The plank's contact darkens as it lands (none while it hovers at the hand-over).
  const gap = 1 + plankDropOffset(storyState.beats.plankDrop) / WORKSHOP.plank.drop;
  const landed = c.plankOpacity * (1 - Math.min(Math.max(gap, 0), 1));
  d.offcutMat.uniforms.uOpacity!.value = landed;
  // The long piece lifts off at the explode: its contact goes with it.
  d.longMat.uniforms.uOpacity!.value =
    landed * (1 - smooth(Math.min(storyState.beats.explode * 4, 1)));
  d.tableMat.uniforms.uOpacity!.value = c.legOpacity * assembled();
}

/** Loads the backdrop for the tier and the light copy; registers the light with the workshop. */
function useSetTextures(): { map: Texture; floor: Texture } | null {
  const tier = useAppStore((st) => st.tier);
  const gl = useThree((st) => st.gl);
  const [maps, setMaps] = useState<{ map: Texture; floor: Texture } | null>(null);
  useEffect(() => {
    let alive = true;
    let loaded: Texture[] = [];
    let env: WebGLRenderTarget | null = null;
    let unregister: (() => void) | null = null;
    const loader = new BitmapTextureLoader();
    Promise.all([
      loader.loadAsync(`/textures/workshop/set-${s.widths[tier]}.avif`),
      loader.loadAsync('/textures/workshop/floor.avif'),
    ]).then(([map, floor]) => {
      loaded = [map, floor];
      if (!alive) return loaded.forEach((t) => t.dispose());
      for (const t of loaded) t.colorSpace = SRGBColorSpace;
      map.minFilter = LinearFilter;
      map.generateMipmaps = false;
      floor.anisotropy = 4;
      void uploadAsync(map, floor).then(() => {
        if (alive) setMaps({ map, floor });
      });
    });
    let cancelJob: (() => void) | null = null;
    loadHDR(s.light).then((hdr) => {
      hdr.mapping = EquirectangularReflectionMapping;
      if (!alive) return hdr.dispose();
      // The room light (PMREM) is GPU work: queued, so it never lands on a busy frame.
      cancelJob = queueGpuWork(() => {
        cancelJob = null;
        // Keep the render target: its texture's own dispose() frees nothing (three only frees
        // render-target textures through the target), so a remount leaked a light map each time.
        env = pmremFor(gl, equirectPmremSize(hdr.image.width)).fromEquirectangular(hdr);
        hdr.dispose();
        unregister = setWorldEnvironment('workshop', env.texture, 0);
      });
    });
    return () => {
      alive = false;
      cancelJob?.();
      unregister?.();
      loaded.forEach((t) => t.dispose());
      env?.dispose();
      setMaps(null);
    };
  }, [tier, gl]);
  return maps;
}

export function WorkshopSet({ shadows }: { shadows: boolean }) {
  const maps = useSetTextures();
  const sky = useMemo(() => {
    if (!maps) return null;
    const m = new GroundedSkybox(maps.map, s.height, s.radius);
    const mat = m.material as { toneMapped: boolean; color: Color };
    // Display-referred: the renderer's AgX curve is baked into the photo already.
    mat.toneMapped = false;
    mat.color.setScalar(s.exposure.hidden);
    m.position.set(s.centre[0], FLOOR_Y + s.height, s.centre[1]);
    m.renderOrder = -1;
    m.frustumCulled = false;
    return m;
  }, [maps]);
  const floor = useMemo(() => (maps ? floorMaterial(maps.floor) : null), [maps]);
  useEffect(() => () => floor?.dispose(), [floor]);
  useEffect(
    () => () => {
      sky?.geometry.dispose();
      (sky?.material as { dispose(): void } | undefined)?.dispose();
    },
    [sky],
  );

  const parts = useMemo(() => {
    const unit = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const legMat = contactMaterial(c.legOpacity);
    const footMat = contactMaterial(c.footprintOpacity);
    const longMat = contactMaterial(0);
    const offcutMat = contactMaterial(0);
    const tableMat = contactMaterial(0);
    const catcher = new ShadowMaterial({ opacity: s.shadowOpacity, depthWrite: false });
    const b = WORKSHOP.bench;
    const [W] = WORKSHOP.plank.size;
    const strip = (mat: ShaderMaterial, z0: number, z1: number) => {
      const m = new Mesh(unit, mat);
      m.scale.set(W + 2 * c.plankBleed, 1, z1 - z0 + 2 * c.plankBleed);
      m.position.set(0, BENCH_TOP_Y + 0.0008, (z0 + z1) / 2);
      return m;
    };
    const long = strip(longMat, PLANK_Z0, CUT_Z);
    const offcut = strip(offcutMat, CUT_Z, PLANK_Z1);
    const benchLegs = BENCH_LEGS.map(([x, z]) => {
      const m = new Mesh(unit, legMat);
      m.scale.set(b.leg * c.legScale, 1, b.leg * c.legScale);
      m.position.set(x, FLOOR_Y + 0.002, z);
      return m;
    });
    const foot = new Mesh(unit, footMat);
    foot.scale.set(b.top[0] * c.footprintScale, 1, b.top[2] * c.footprintScale);
    foot.position.set(0, FLOOR_Y + 0.0015, b.offsetZ);
    const table = TABLE_LEGS.map((leg) => {
      const m = new Mesh(unit, tableMat);
      m.scale.set(leg.size[0] * c.legScale, 1, leg.size[2] * c.legScale);
      m.position.set(leg.assembled.p[0], FLOOR_Y + 0.002, leg.assembled.p[2]);
      return m;
    });
    for (const m of [long, offcut, foot, ...benchLegs, ...table]) m.renderOrder = 1;
    const driven: Driven = { longMat, offcutMat, tableMat };
    return {
      unit,
      legMat,
      footMat,
      catcher,
      driven,
      meshes: [long, offcut, foot, ...benchLegs, ...table],
    };
  }, []);
  useEffect(
    () => () => {
      parts.unit.dispose();
      const d = parts.driven;
      for (const m of [
        parts.legMat,
        parts.footMat,
        d.longMat,
        d.offcutMat,
        d.tableMat,
        parts.catcher,
      ])
        m.dispose();
    },
    [parts],
  );

  useFrame(() => apply(sky, floor, parts.driven));

  return (
    <>
      {sky && <primitive object={sky} />}
      {floor && (
        <mesh
          position={[s.centre[0], FLOOR_Y + 0.0005, s.centre[1]]}
          rotation-x={-Math.PI / 2}
          material={floor}
          renderOrder={-1}
        >
          <circleGeometry args={[s.radius * 0.97, 96]} />
        </mesh>
      )}
      {shadows && (
        <mesh
          position={[s.centre[0], FLOOR_Y + 0.001, s.centre[1]]}
          rotation-x={-Math.PI / 2}
          material={parts.catcher}
          receiveShadow
        >
          <planeGeometry args={[s.radius, s.radius]} />
        </mesh>
      )}
      {parts.meshes.map((m, i) => (
        <primitive key={i} object={m} />
      ))}
    </>
  );
}
