'use client';

import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  ShaderMaterial,
  Vector2,
  type PerspectiveCamera,
  type WebGLRenderer,
} from 'three';
import { createRandom } from '@/scenes/forest/layout';

export interface SawdustProps {
  /** Pool size: the oldest particle is reused when a new one is needed. */
  count: number;
  size: number;
  colour: string;
  /** Launch speed range (m/s), sideways spread (share of speed), gravity and air drag (1/s). */
  speed: readonly [number, number];
  spread: number;
  gravity: number;
  drag: number;
  /** Seconds before a particle fades away. */
  life: number;
  /** Where particles come to rest: on the plank inside its footprint, else on the bench top. */
  restPlankY: number;
  restBenchY: number;
  plankHalfX: number;
  plankZ: readonly [number, number];
  benchHalfX: number;
  benchZ: readonly [number, number];
  floorY: number;
}

/**
 * The emitter, driven from outside each frame: `emit(n, x, y, z, dirX)` throws n particles from a
 * point, mostly toward dirX. Pooled ring buffer with preallocated attributes and a fixed random
 * table, so emitting allocates nothing.
 */
export interface SawdustEmitter {
  emit: (n: number, x: number, y: number, z: number, dirX: number, time: number) => void;
}

const vertexShader = /* glsl */ `
attribute float aBirth;
attribute vec3 aVel;
uniform float uTime;
uniform float uSize;
uniform float uScale;
uniform float uGravity;
uniform float uDrag;
uniform float uLife;
uniform float uRestPlankY;
uniform float uRestBenchY;
uniform float uPlankHalfX;
uniform vec2 uPlankZ;
uniform float uBenchHalfX;
uniform vec2 uBenchZ;
uniform float uFloorY;
varying float vAlpha;
void main() {
  float t = uTime - aBirth;
  if (aBirth < 0.0 || t < 0.0 || t > uLife) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    vAlpha = 0.0;
    return;
  }
  // Ballistic flight with linear drag (closed form): x = v (1 - e^-kt) / k, gravity on y.
  float k = uDrag;
  float e = 1.0 - exp(-k * t);
  vec3 p = position + aVel * e / k;
  p.y -= uGravity * (t / k - e / (k * k));
  bool onPlank = abs(p.x) < uPlankHalfX && p.z > uPlankZ.x && p.z < uPlankZ.y;
  bool onBench = abs(p.x) < uBenchHalfX && p.z > uBenchZ.x && p.z < uBenchZ.y;
  float rest = onPlank ? uRestPlankY : onBench ? uRestBenchY : uFloorY;
  // Rest on the surface by the chip's radius, so the sprite does not sink into it.
  p.y = max(p.y, rest + uSize * 0.5);
  vAlpha = 1.0 - smoothstep(uLife * 0.7, uLife, t);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uSize * uScale / -mv.z;
}
`;

const fragmentShader = /* glsl */ `
uniform vec3 uColour;
varying float vAlpha;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  if (r > 1.0) discard;
  gl_FragColor = vec4(uColour * (0.8 + 0.2 * (1.0 - r)), vAlpha);
}
`;

/** Random values per slot (direction and speed), drawn once. */
const RANDOMS_PER_SLOT = 3;

function createPool(props: SawdustProps) {
  const { count } = props;
  const geometry = new BufferGeometry();
  const position = new Float32BufferAttribute(new Float32Array(count * 3), 3);
  const velocity = new Float32BufferAttribute(new Float32Array(count * 3), 3);
  const birth = new Float32BufferAttribute(new Float32Array(count).fill(-1), 1);
  geometry.setAttribute('position', position);
  geometry.setAttribute('aVel', velocity);
  geometry.setAttribute('aBirth', birth);
  const rand = createRandom(97);
  const randoms = new Float32Array(count * RANDOMS_PER_SLOT);
  for (let i = 0; i < randoms.length; i++) randoms[i] = rand();
  const state = { next: 0 };

  const emitter: SawdustEmitter = {
    emit(n, x, y, z, dirX, time) {
      if (n <= 0) return;
      const [s0, s1] = props.speed;
      for (let j = 0; j < n; j++) {
        const i = state.next;
        state.next = (i + 1) % count;
        const r0 = randoms[i * RANDOMS_PER_SLOT]!;
        const r1 = randoms[i * RANDOMS_PER_SLOT + 1]!;
        const r2 = randoms[i * RANDOMS_PER_SLOT + 2]!;
        const speed = s0 + (s1 - s0) * r0;
        position.setXYZ(i, x, y, z);
        velocity.setXYZ(
          i,
          dirX * speed * (0.6 + 0.4 * r1),
          speed * (0.3 + 0.7 * r2),
          (r1 - 0.5) * 2 * props.spread * speed,
        );
        birth.setX(i, time);
      }
      position.needsUpdate = true;
      velocity.needsUpdate = true;
      birth.needsUpdate = true;
    },
  };
  return { geometry, emitter };
}

function setUniforms(
  material: ShaderMaterial,
  gl: WebGLRenderer,
  camera: PerspectiveCamera,
  t: number,
) {
  material.uniforms.uScale!.value =
    camera.projectionMatrix.elements[5]! * gl.domElement.height * 0.5;
  material.uniforms.uTime!.value = t;
}

/**
 * Sawdust: pooled GPU particles. The CPU only writes a particle's start (position, velocity,
 * birth time) when it is emitted; flight, landing and fading run in the vertex shader.
 */
export function Sawdust({
  onReady,
  ...props
}: SawdustProps & { onReady: (emitter: SawdustEmitter | null) => void }) {
  const pool = useMemo(
    () => createPool(props),
    // The pool is sized once per mount; changing tier remounts the scene.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [props.count],
  );
  const material = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader,
        fragmentShader,
        transparent: true,
        depthWrite: false,
        uniforms: {
          uTime: { value: 0 },
          uSize: { value: props.size },
          uScale: { value: 1 },
          uGravity: { value: props.gravity },
          uDrag: { value: props.drag },
          uLife: { value: props.life },
          uRestPlankY: { value: props.restPlankY },
          uRestBenchY: { value: props.restBenchY },
          uPlankHalfX: { value: props.plankHalfX },
          uPlankZ: { value: new Vector2(props.plankZ[0], props.plankZ[1]) },
          uBenchHalfX: { value: props.benchHalfX },
          uBenchZ: { value: new Vector2(props.benchZ[0], props.benchZ[1]) },
          uFloorY: { value: props.floorY },
          uColour: { value: new Color(props.colour) },
        },
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  useEffect(() => {
    onReady(pool.emitter);
    return () => {
      onReady(null);
      pool.geometry.dispose();
      material.dispose();
    };
  }, [pool, material, onReady]);
  useFrame(({ gl, camera, clock }) =>
    setUniforms(material, gl, camera as PerspectiveCamera, clock.elapsedTime),
  );
  return <points geometry={pool.geometry} material={material} frustumCulled={false} />;
}
