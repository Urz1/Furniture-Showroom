'use client';

import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import {
  AdditiveBlending,
  BoxGeometry,
  type BufferGeometry,
  Color,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Quaternion,
  ShaderMaterial,
  Vector3,
  type Texture,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { noiseGlsl } from '@/three/materials/woodGrain/glsl/noise.glsl';
import { WORKSHOP } from './config';
import { BENCH_TOP_Y, FLOOR_Y, SHAFT_POS, WINDOW_DIR, WINDOW_POS } from './layout';
import { benchDim } from './WorkshopLight';

/** The shaft box's long (z) axis turned onto the window light's direction. */
const SHAFT_QUAT = new Quaternion().setFromUnitVectors(
  new Vector3(0, 0, 1),
  new Vector3(...WINDOW_DIR),
);

const r = WORKSHOP.room;

/** Floorboards: stripes of slightly different tone with seams and grain noise (world-space xz). */
function createFloorMaterial(): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ color: r.floor.colour, roughness: r.floor.roughness });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uBoard = { value: r.floor.boardWidth };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vFloorPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFloorPos = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nuniform float uBoard;\nvarying vec3 vFloorPos;\n${noiseGlsl}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
float bx = vFloorPos.x / uBoard;
float id = floor(bx);
float seam = smoothstep(0.0, 0.04, fract(bx)) * smoothstep(1.0, 0.96, fract(bx));
float tone = 0.85 + 0.3 * wg_hash11(id * 7.1);
float grain = wg_snoise(vec3(vFloorPos.x * 40.0, vFloorPos.y * 1.5 + id * 13.0, 0.0));
diffuseColor.rgb *= tone * (0.92 + 0.08 * grain) * mix(0.45, 1.0, seam);`,
      );
  };
  m.customProgramCacheKey = () => 'workshopFloor';
  return m;
}

/** Soft dark blob where things meet the floor or wall: a stand-in for baked ambient occlusion. */
function createContactMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uColour: { value: new Color(WORKSHOP.contact.colour) },
      uOpacity: { value: WORKSHOP.contact.opacity },
    },
    vertexShader:
      'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 uColour; uniform float uOpacity; varying vec2 vUv;
void main(){ vec2 d = (vUv - 0.5) * 2.0; float a = 1.0 - smoothstep(0.0, 1.0, length(d)); gl_FragColor = vec4(uColour, a * a * uOpacity); }`,
  });
}

/** Light shaft through the window: an additive box along the window light, soft at its edges. */
function createShaftMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: { uColour: { value: SHAFT_GLOW.clone() } },
    vertexShader:
      'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 uColour; varying vec3 vP;
void main(){ float edge = (1.0 - smoothstep(0.2, 0.5, abs(vP.x))) * (1.0 - smoothstep(0.2, 0.5, abs(vP.y)));
float along = smoothstep(0.5, 0.3, vP.z) * smoothstep(-0.5, 0.1, vP.z);
gl_FragColor = vec4(uColour * edge * along, 1.0); }`,
  });
}

interface ToolPart {
  pos: [number, number, number];
  size: [number, number, number];
  steel?: boolean;
}
/** Tools on the board (x, y offsets on the board; boxes, thin). Hammer, square, chisels, saw, level. */
const TOOLS: ToolPart[] = [
  { pos: [-0.95, 0.05, 0], size: [0.03, 0.32, 0.03] },
  { pos: [-0.95, 0.22, 0], size: [0.12, 0.035, 0.035], steel: true },
  { pos: [-0.65, 0.0, 0], size: [0.03, 0.4, 0.004], steel: true },
  { pos: [-0.55, -0.18, 0], size: [0.24, 0.03, 0.004], steel: true },
  { pos: [-0.3, -0.05, 0], size: [0.022, 0.26, 0.022] },
  { pos: [-0.22, -0.05, 0], size: [0.022, 0.24, 0.022] },
  { pos: [-0.14, -0.05, 0], size: [0.022, 0.22, 0.022] },
  { pos: [0.25, 0.0, 0], size: [0.5, 0.13, 0.003], steel: true },
  { pos: [0.55, -0.02, 0], size: [0.09, 0.14, 0.03] },
  { pos: [0.85, 0.15, 0], size: [0.55, 0.05, 0.035] },
  { pos: [0.85, -0.2, 0], size: [0.07, 0.22, 0.07] },
];

/** The tools on the board, merged by material: two draw calls for the whole wall. */
function toolGeometries(): { steel: BufferGeometry; handle: BufferGeometry } {
  const merge = (steel: boolean) => {
    const parts = TOOLS.filter((t) => !!t.steel === steel).map((t) =>
      new BoxGeometry(...t.size).translate(t.pos[0], t.pos[1], 0.02 + t.size[2] / 2),
    );
    const g = mergeGeometries(parts, false);
    parts.forEach((p) => p.dispose());
    return g;
  };
  return { steel: merge(true), handle: merge(false) };
}

const WINDOW_GLOW = new Color(r.window.glow).multiplyScalar(r.window.intensity);
const SHAFT_GLOW = new Color(r.window.glow).multiplyScalar(r.shaft.strength);

/** The window and its shaft dim with the window light (a cloud passing) once the parts explode. */
function applyWindow(glass: MeshBasicMaterial, shaft: ShaderMaterial): void {
  const share = benchDim(WORKSHOP.light.benchDim.window);
  glass.color.copy(WINDOW_GLOW).multiplyScalar(share);
  (shaft.uniforms.uColour!.value as Color).copy(SHAFT_GLOW).multiplyScalar(share);
}

/** Room shell: floorboards, back wall with the tool board, left wall with a glowing window. */
export function Room({ env }: { env: Texture }) {
  const mats = useMemo(
    () => ({
      floor: createFloorMaterial(),
      wall: new MeshStandardMaterial({ color: r.backWall.colour, roughness: 0.95 }),
      side: new MeshStandardMaterial({ color: r.leftWall.colour, roughness: 0.95 }),
      board: new MeshStandardMaterial({ color: r.toolBoard.colour, roughness: 0.85 }),
      steel: new MeshStandardMaterial({
        color: r.steel,
        metalness: 0.8,
        roughness: 0.4,
        envMap: env,
        envMapIntensity: WORKSHOP.env.metalIntensity,
      }),
      handle: new MeshStandardMaterial({ color: r.handle, roughness: 0.7 }),
      window: new MeshBasicMaterial({
        color: WINDOW_GLOW.clone(),
        toneMapped: true,
      }),
      contact: createContactMaterial(),
      shaft: createShaftMaterial(),
    }),
    [env],
  );
  useEffect(() => () => Object.values(mats).forEach((m) => m.dispose()), [mats]);
  useFrame(() => applyWindow(mats.window, mats.shaft));

  const tools = useMemo(() => toolGeometries(), []);
  useEffect(
    () => () => {
      tools.steel.dispose();
      tools.handle.dispose();
    },
    [tools],
  );
  const wallY = FLOOR_Y + r.backWall.size[1] / 2;
  const boardY = BENCH_TOP_Y + r.toolBoard.y;
  const b = WORKSHOP.bench;
  const shaftLength = r.shaft.length;
  return (
    <>
      <mesh position-y={FLOOR_Y} rotation-x={-Math.PI / 2} material={mats.floor} receiveShadow>
        <planeGeometry args={[r.floor.size, r.floor.size]} />
      </mesh>
      <mesh position={[0, wallY, r.backWall.z]} material={mats.wall} receiveShadow>
        <planeGeometry args={r.backWall.size} />
      </mesh>
      <mesh
        position={[r.leftWall.x, wallY, 0]}
        rotation-y={Math.PI / 2}
        material={mats.side}
        receiveShadow
      >
        <planeGeometry args={r.leftWall.size} />
      </mesh>
      <mesh position={WINDOW_POS} rotation-y={Math.PI / 2} material={mats.window}>
        <planeGeometry args={r.window.size} />
      </mesh>
      <mesh position={SHAFT_POS} quaternion={SHAFT_QUAT} material={mats.shaft} renderOrder={2}>
        <boxGeometry
          args={[r.window.size[0] * r.shaft.scale, r.window.size[1] * r.shaft.scale, shaftLength]}
        />
      </mesh>
      <group position={[0, boardY, r.backWall.z + 0.02]}>
        <mesh material={mats.board} receiveShadow>
          <boxGeometry args={[r.toolBoard.size[0], r.toolBoard.size[1], 0.02]} />
        </mesh>
        <mesh geometry={tools.steel} material={mats.steel} />
        <mesh geometry={tools.handle} material={mats.handle} />
      </group>
      {/* Contact shadows under the bench and along the wall foot. */}
      <mesh
        position={[0, FLOOR_Y + 0.002, b.offsetZ]}
        rotation-x={-Math.PI / 2}
        material={mats.contact}
      >
        <planeGeometry
          args={[
            b.top[0] * WORKSHOP.contact.benchScale[0],
            b.top[2] * WORKSHOP.contact.benchScale[1],
          ]}
        />
      </mesh>
      <mesh
        position={[0, FLOOR_Y + 0.003, r.backWall.z + WORKSHOP.contact.wallOffset]}
        rotation-x={-Math.PI / 2}
        material={mats.contact}
      >
        <planeGeometry args={[r.backWall.size[0], WORKSHOP.contact.wallDepth]} />
      </mesh>
    </>
  );
}
