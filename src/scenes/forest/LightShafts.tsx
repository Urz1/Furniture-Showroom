'use client';

import { useFrame } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import {
  AdditiveBlending,
  Color,
  CylinderGeometry,
  FogExp2,
  InstancedMesh,
  Matrix4,
  Quaternion,
  ShaderMaterial,
  Vector3,
} from 'three';
import { storyState } from '@/story/storyState';
import { FOREST } from './config';
import { toOutputColour } from './fogGlow';
import { noiseGlsl } from './glsl';
import { placeShafts } from './layout';

/** Radial segments of each cone; the soft edges hide the facets. */
const SHAFT_SEGMENTS = 20;
/** Shafts are dimmer before first light and reach full strength as the light comes up. */
const SHAFT_DAWN_FLOOR = 0.4;

const vertexShader = /* glsl */ `
varying vec3 vWorld;
varying vec3 vNormalW;
varying float vAlong;
uniform float uLength;
void main() {
  vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vNormalW = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
  vAlong = position.y / uLength;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const fragmentShader = /* glsl */ `
uniform vec3 uColour;
uniform float uIntensity;
uniform float uTime;
uniform float uDrift;
uniform float uNearFade;
uniform float uFogDensity;
varying vec3 vWorld;
varying vec3 vNormalW;
varying float vAlong;
${noiseGlsl}
void main() {
  vec3 toCam = cameraPosition - vWorld;
  float dist = length(toCam);
  vec3 view = toCam / dist;
  // Bright through the middle of the beam, fading to nothing at its silhouette.
  float core = pow(abs(dot(view, normalize(vNormalW))), 1.5);
  // Fade in off the ground and out toward the sky end.
  float along = smoothstep(0.0, 0.08, vAlong) * pow(1.0 - vAlong, 1.4);
  // Slow drifting dust inside the beam.
  float dust = 0.65 + 0.35 * wg_snoise(vWorld * 0.7 + vec3(0.0, -uTime * uDrift, uTime * uDrift * 0.5));
  float near = smoothstep(uNearFade * 0.4, uNearFade, dist);
  float fog = exp(-pow(uFogDensity * dist, 2.0));
  float a = core * along * dust * near * fog * uIntensity;
  gl_FragColor = vec4(uColour * a, 1.0);
}
`;

/** Volumetric-looking light shafts on high tier: additive cones along the sun direction. */
export function LightShafts() {
  const s = FOREST.shafts;
  const ref = useRef<InstancedMesh>(null);
  const shafts = useMemo(() => placeShafts(), []);
  const geometry = useMemo(
    () =>
      new CylinderGeometry(s.radius[1], s.radius[0], s.length, SHAFT_SEGMENTS, 1, true).translate(
        0,
        s.length / 2,
        0,
      ),
    [s.length, s.radius],
  );
  const material = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader,
        fragmentShader,
        uniforms: {
          uColour: { value: toOutputColour(new Color(s.colour)) },
          uIntensity: { value: 0 },
          uTime: { value: 0 },
          uDrift: { value: s.drift },
          uNearFade: { value: s.nearFade },
          uFogDensity: { value: 0 },
          uLength: { value: s.length },
        },
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    [s.colour, s.drift, s.nearFade, s.length],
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
    const up = new Vector3(0, 1, 0);
    const dir = new Vector3(...FOREST.light.sunDirection).normalize();
    const q = new Quaternion().setFromUnitVectors(up, dir);
    const m = new Matrix4();
    const one = new Vector3(1, 1, 1);
    const p = new Vector3();
    shafts.forEach((sh, i) => {
      m.compose(p.set(sh.x, sh.y, sh.z), q, one);
      mesh.setMatrixAt(i, m);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [shafts]);

  useFrame(({ clock, scene }) => {
    const mesh = ref.current;
    if (!mesh) return;
    const u = (mesh.material as ShaderMaterial).uniforms;
    u.uTime!.value = clock.elapsedTime;
    const rise = storyState.beats.forestWalk;
    u.uIntensity!.value = s.intensity * (SHAFT_DAWN_FLOOR + (1 - SHAFT_DAWN_FLOOR) * rise);
    u.uFogDensity!.value = scene.fog instanceof FogExp2 ? scene.fog.density : 0;
  });

  return <instancedMesh ref={ref} args={[geometry, material, shafts.length]} renderOrder={2} />;
}
