'use client';

import { useFrame } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import {
  Color,
  FogExp2,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  PlaneGeometry,
  Quaternion,
  ShaderMaterial,
  Vector3,
} from 'three';
import { storyState } from '@/story/storyState';
import { FOREST } from './config';
import { fogGlowParsGlsl, fogGlowUniforms, toOutputColour } from './fogGlow';
import { noiseGlsl } from './glsl';
import { placeMist } from './layout';

/** Mist is a touch denser before first light and thins as the light comes up. */
const MIST_RISE_THINNING = 0.3;

const vertexShader = /* glsl */ `
attribute float aPhase;
uniform float uTime;
uniform float uDrift;
uniform float uSpeed;
uniform float uNearFade;
uniform float uPush;
varying vec2 vUv;
varying float vFade;
varying float vDist;
varying float vPhase;
varying vec3 vView;
void main() {
  vec3 c = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  float size = length(instanceMatrix[0].xyz);
  // Slow wander, each sprite on its own phase.
  float t = uTime * uSpeed;
  c.x += sin(t + aPhase) * uDrift;
  c.z += cos(t * 0.7 + aPhase * 1.3) * uDrift * 0.6;
  c.y += sin(t * 0.5 + aPhase) * 0.15;
  // The camera parts the mist slightly as it walks through.
  vec3 toC = c - cameraPosition;
  float d = length(toC);
  vec2 side = toC.xz / max(length(toC.xz), 1e-3);
  c.xz += side * uPush * (1.0 - smoothstep(0.0, uNearFade, d));
  vec4 mv = viewMatrix * vec4(c, 1.0);
  mv.xy += position.xy * size;
  gl_Position = projectionMatrix * mv;
  vUv = position.xy + 0.5;
  vFade = smoothstep(uNearFade * 0.5, uNearFade, d);
  vDist = -mv.z;
  vView = mv.xyz;
  vPhase = aPhase;
}
`;

const fragmentShader = /* glsl */ `
#ifdef MIST_DETAIL
${noiseGlsl}
#endif
${fogGlowParsGlsl}
uniform vec3 uColour;
uniform vec3 uFogColour;
uniform float uFogDensity;
uniform float uOpacity;
uniform float uTime;
varying vec2 vUv;
varying float vFade;
varying float vDist;
varying float vPhase;
varying vec3 vView;
void main() {
  vec2 q = vUv * 2.0 - 1.0;
  float r2 = dot(q, q);
  if (r2 > 1.0) discard;
  float a = (1.0 - r2) * (1.0 - r2);
#ifdef MIST_DETAIL
  // Wisps: soft noise breaks up the disc so sprites don't read as blobs.
  a *= 0.55 + 0.45 * wg_snoise(vec3(q * 1.4, vPhase + uTime * 0.02));
#endif
  float fog = 1.0 - exp(-pow(uFogDensity * vDist, 2.0) - fr_groundFog(vView));
  vec3 col = mix(uColour, fr_fogColour(uFogColour, vView), fog);
  gl_FragColor = vec4(col, a * uOpacity * vFade * (1.0 - fog * 0.6));
}
`;

/** Low mist: soft camera-facing sprites drifting on the GPU (only uniforms change per frame). */
export function Mist({ count, detail }: { count: number; detail: boolean }) {
  const m = FOREST.mist;
  const ref = useRef<InstancedMesh>(null);
  const sprites = useMemo(() => placeMist(count), [count]);
  const geometry = useMemo(() => {
    const g = new PlaneGeometry(1, 1);
    g.setAttribute(
      'aPhase',
      new InstancedBufferAttribute(
        Float32Array.from(sprites, (s) => s.phase),
        1,
      ),
    );
    return g;
  }, [sprites]);
  const material = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader,
        fragmentShader,
        defines: detail ? { MIST_DETAIL: '' } : {},
        uniforms: {
          uColour: { value: toOutputColour(new Color(m.colour)) },
          uFogColour: { value: new Color() },
          uFogDensity: { value: 0 },
          uOpacity: { value: m.opacity },
          uTime: { value: 0 },
          uDrift: { value: m.drift },
          uSpeed: { value: m.speed },
          uNearFade: { value: m.nearFade },
          uPush: { value: m.push },
          ...fogGlowUniforms,
        },
        transparent: true,
        depthWrite: false,
      }),
    [detail, m.colour, m.opacity, m.drift, m.speed, m.nearFade, m.push],
  );
  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material],
  );

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const mat = new Matrix4();
    const q = new Quaternion();
    const p = new Vector3();
    const s = new Vector3();
    sprites.forEach((sp, i) => {
      mat.compose(p.set(sp.x, sp.y, sp.z), q, s.setScalar(sp.size));
      mesh.setMatrixAt(i, mat);
    });
    mesh.instanceMatrix.needsUpdate = true;
    // Sprites move in the shader; CPU bounds can't follow them, and the batch is one draw.
    mesh.frustumCulled = false;
  }, [sprites]);

  useFrame(({ clock, scene }) => {
    const mesh = ref.current;
    if (!mesh) return;
    const u = (mesh.material as ShaderMaterial).uniforms;
    u.uTime!.value = clock.elapsedTime;
    u.uOpacity!.value = m.opacity * (1 - MIST_RISE_THINNING * storyState.beats.forestWalk);
    if (scene.fog instanceof FogExp2) {
      toOutputColour(scene.fog.color, u.uFogColour!.value as Color);
      u.uFogDensity!.value = scene.fog.density;
    }
  });

  if (sprites.length === 0) return null;
  return <instancedMesh ref={ref} args={[geometry, material, sprites.length]} renderOrder={1} />;
}
