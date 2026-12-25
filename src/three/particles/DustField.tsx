'use client';

import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import {
  AdditiveBlending,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  ShaderMaterial,
  Vector2,
  Vector3,
  type PerspectiveCamera,
  type WebGLRenderer,
} from 'three';
import { createRandom } from '@/scenes/forest/layout';
import { noiseGlsl } from '@/three/materials/woodGrain/glsl/noise.glsl';

export interface DustFieldProps {
  count: number;
  /** Box the dust fills (local space), and wraps around in. */
  min: readonly [number, number, number];
  max: readonly [number, number, number];
  /** Mote diameter (m). */
  size: number;
  colour: string;
  /** Brightness outside and (added) inside the light shaft. */
  base: number;
  shaft: number;
  /** The shaft: a point on its axis, its direction and radius (local space). */
  shaftOrigin: readonly [number, number, number];
  shaftDirection: readonly [number, number, number];
  shaftRadius: number;
  /** Drift speed (m/s) and curl-noise scale (per m). */
  speed: number;
  noiseScale: number;
  /** Camera distance (m) over which motes fade in, so none blooms into a blob at the lens. */
  nearFade: readonly [number, number];
  seed?: number;
}

const vertexShader = /* glsl */ `
uniform float uTime;
uniform vec3 uMin;
uniform vec3 uMax;
uniform float uSize;
uniform float uScale;
uniform float uSpeed;
uniform float uNoiseScale;
uniform vec3 uShaftO;
uniform vec3 uShaftD;
uniform float uShaftR;
uniform float uBase;
uniform float uShaft;
uniform vec2 uNearFade;
varying float vBright;
${noiseGlsl}
/** Divergence-free drift: curl of a 3-noise vector potential (central differences). */
float nz(vec3 p, float o) { return wg_snoise(p + o); }
vec3 curl(vec3 p) {
  const float e = 0.1;
  vec3 dx = vec3(e, 0.0, 0.0), dy = vec3(0.0, e, 0.0), dz = vec3(0.0, 0.0, e);
  float x = (nz(p + dy, 57.0) - nz(p - dy, 57.0)) - (nz(p + dz, 31.0) - nz(p - dz, 31.0));
  float y = (nz(p + dz, 0.0) - nz(p - dz, 0.0)) - (nz(p + dx, 57.0) - nz(p - dx, 57.0));
  float z = (nz(p + dx, 31.0) - nz(p - dx, 31.0)) - (nz(p + dy, 0.0) - nz(p - dy, 0.0));
  return vec3(x, y, z) / (2.0 * e);
}
void main() {
  vec3 span = uMax - uMin;
  vec3 p = uMin + position * span;
  p += curl(p * uNoiseScale + uTime * 0.02) * uSpeed * 8.0 + vec3(0.3, 0.1, 0.2) * uSpeed * uTime;
  p = uMin + mod(p - uMin, span);
  vec3 rel = p - uShaftO;
  float d = length(rel - uShaftD * dot(rel, uShaftD));
  vBright = uBase + uShaft * (1.0 - smoothstep(0.0, uShaftR, d));
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  // Fade motes right at the lens instead of letting them grow into blobs.
  vBright *= smoothstep(uNearFade.x, uNearFade.y, -mv.z);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uSize * uScale / -mv.z;
}
`;

const fragmentShader = /* glsl */ `
uniform vec3 uColour;
varying float vBright;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  float a = 1.0 - smoothstep(0.2, 1.0, r);
  gl_FragColor = vec4(uColour * vBright * a, 1.0);
}
`;

function setScale(
  material: ShaderMaterial,
  gl: WebGLRenderer,
  camera: PerspectiveCamera,
  t: number,
) {
  // Pixels per metre at 1 m distance: projection scale times half the drawing-buffer height.
  material.uniforms.uScale!.value =
    camera.projectionMatrix.elements[5]! * gl.domElement.height * 0.5;
  material.uniforms.uTime!.value = t;
}

/**
 * Floating dust: GPU points drifting on curl noise inside a box, bright where they cross a light
 * shaft. Nothing moves on the CPU; one draw call.
 */
export function DustField(props: DustFieldProps) {
  const { count, seed = 7 } = props;
  const geometry = useMemo(() => {
    const rand = createRandom(seed);
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < pos.length; i++) pos[i] = rand();
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(pos, 3));
    return g;
  }, [count, seed]);
  const material = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader,
        fragmentShader,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uMin: { value: new Vector3(...props.min) },
          uMax: { value: new Vector3(...props.max) },
          uSize: { value: props.size },
          uScale: { value: 1 },
          uSpeed: { value: props.speed },
          uNoiseScale: { value: props.noiseScale },
          uShaftO: { value: new Vector3(...props.shaftOrigin) },
          uShaftD: { value: new Vector3(...props.shaftDirection).normalize() },
          uShaftR: { value: props.shaftRadius },
          uBase: { value: props.base },
          uShaft: { value: props.shaft },
          uNearFade: { value: new Vector2(props.nearFade[0], props.nearFade[1]) },
          uColour: { value: new Color(props.colour) },
        },
      }),
    // Built once per mount: dust settings are static config.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material],
  );
  useFrame(({ gl, camera, clock }) =>
    setScale(material, gl, camera as PerspectiveCamera, clock.elapsedTime),
  );
  return <points geometry={geometry} material={material} frustumCulled={false} />;
}
