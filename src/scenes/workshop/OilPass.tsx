'use client';

import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  BufferGeometry,
  Float32BufferAttribute,
  LinearFilter,
  Mesh,
  OrthographicCamera,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Vector2,
  WebGLRenderTarget,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { grainWoodUniforms } from '@/scenes/grain/grainWood';
import { storyState } from '@/story/storyState';
import { noiseGlsl } from '@/three/materials/woodGrain/glsl/noise.glsl';
import type { Tier } from '@/three/quality/tiers';
import { WORKSHOP } from './config';
import { LONG_PIECE_Z, TABLE_SIZE, TABLE_TOP_Y } from './layout';
import { TOP_DEPTH } from './table';
import { FRAME_UNIFORMS } from './tableWood';

const o = WORKSHOP.oil;
const c = WORKSHOP.cloth;
/** Share of each stroke spent turning across to the next one at the end of the top. */
const TURN = 0.12;
/** Shader loop bound (WebGL needs a constant); strokes beyond it are ignored. */
const MAX_STROKES = 8;

/** Cloth position on the top (u across, v along, 0..1) at pass progress s. Pure. */
export function clothUv(s: number, out: { u: number; v: number }) {
  const n = o.strokes;
  const x = Math.min(Math.max(s, 0), 1) * n;
  const k = Math.min(Math.floor(x), n - 1);
  const f = x - k;
  const run = Math.min(f / (1 - TURN), 1);
  const turn = k < n - 1 ? Math.max((f - (1 - TURN)) / TURN, 0) : 0;
  const turnEased = turn * turn * (3 - 2 * turn);
  out.u = (k + 0.5 + turnEased) / n;
  out.v = k % 2 === 0 ? run : 1 - run;
  return out;
}

const maskVertex = /* glsl */ `
varying vec2 vUv;
void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const maskFragment = /* glsl */ `
uniform float uS;
uniform float uN;
uniform float uTurn;
uniform vec2 uSize;
uniform float uRadius;
uniform float uSpread;
uniform float uSoft;
uniform float uSoak;
uniform float uRagged;
uniform vec2 uNoiseFreq;
varying vec2 vUv;
${noiseGlsl}
void main() {
  vec2 pm = (vUv - 0.5) * uSize;
  // Oil runs along the fibres (v) further than across them: noise stretched along the grain.
  vec3 q = vec3(pm.x * uNoiseFreq.x, pm.y * uNoiseFreq.y, 0.0);
  float n = 0.65 * wg_snoise(q) + 0.35 * wg_snoise(q * 2.3 + 5.0);
  float m = 0.0;
  for (int k = 0; k < ${MAX_STROKES}; k++) {
    float fk = float(k);
    if (fk >= uN) break;
    float along = mod(fk, 2.0) < 0.5 ? vUv.y : 1.0 - vUv.y;
    // When the cloth passed this texel's spot on stroke k (share of the whole pass).
    float age = uS - (fk + along * (1.0 - uTurn)) / uN;
    if (age <= 0.0) continue;
    float d = abs(vUv.x - (fk + 0.5) / uN) * uSize.x;
    // A wet band that keeps creeping outward as it soaks in, with a ragged edge.
    float r = uRadius + uSpread * sqrt(age) + n * uRagged;
    float cover = 1.0 - smoothstep(r - uSoft, r + uSoft, d);
    m = max(m, cover * smoothstep(0.0, uSoak, age));
  }
  gl_FragColor = vec4(vec3(m), 1.0);
}
`;

function createMask(tier: Tier) {
  const [w, h] = o.maskSize[tier];
  const target = new WebGLRenderTarget(w, h, {
    minFilter: LinearFilter,
    magFilter: LinearFilter,
    depthBuffer: false,
  });
  const material = new ShaderMaterial({
    vertexShader: maskVertex,
    fragmentShader: maskFragment,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      uS: { value: 0 },
      uN: { value: o.strokes },
      uTurn: { value: TURN },
      uSize: { value: new Vector2(TOP_DEPTH, TABLE_SIZE.length) },
      uRadius: { value: o.radius },
      uSpread: { value: o.spread },
      uSoft: { value: o.soft },
      uSoak: { value: o.soak },
      uRagged: { value: o.ragged },
      uNoiseFreq: { value: new Vector2(o.noiseFreq[0], o.noiseFreq[1]) },
    },
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const quad = new Mesh(geometry, material);
  quad.frustumCulled = false;
  const scene = new Scene();
  scene.add(quad);
  return { target, material, geometry, scene, camera: new OrthographicCamera(), last: -1 };
}
type Mask = ReturnType<typeof createMask>;

function renderMask(gl: WebGLRenderer, mask: Mask, s: number): void {
  if (s === mask.last) return;
  mask.last = s;
  mask.material.uniforms.uS!.value = s;
  const prev = gl.getRenderTarget();
  gl.setRenderTarget(mask.target);
  gl.render(mask.scene, mask.camera);
  gl.setRenderTarget(prev);
}

/** A soft folded pad: a flattened sphere with gentle fold relief (deterministic). */
function clothGeometry(): SphereGeometry {
  const g = new SphereGeometry(0.5, 28, 14);
  const pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const f = c.foldFreq * Math.PI * 2;
    const fold = 1 + c.folds * (Math.sin(x * f + z * 1.7) * Math.cos(z * f * 0.8 - x));
    // Flat underneath: it lies on the wood.
    pos.setXYZ(i, x * fold * c.size[0], Math.max(y, -0.2) * c.size[1], z * fold * c.size[2]);
  }
  g.computeVertexNormals();
  return g;
}

const smooth = (t: number) => t * t * (3 - 2 * t);

function applyCloth(cloth: Mesh | null, s: number, at: { u: number; v: number }) {
  if (!cloth) return;
  const active = s > 0 && s < 1;
  cloth.visible = active;
  if (!active) return;
  clothUv(s, at);
  const land = Math.min(
    smooth(Math.min(s / c.landShare, 1)),
    smooth(Math.min((1 - s) / c.landShare, 1)),
  );
  cloth.position.set(
    WORKSHOP.table.centreX + (at.u - 0.5) * TOP_DEPTH,
    TABLE_TOP_Y + c.size[1] * 0.2 + (1 - land) * c.lift,
    LONG_PIECE_Z + (at.v - 0.5) * TABLE_SIZE.length,
  );
  // A hand's slight twist as it wipes.
  cloth.rotation.y = Math.sin(s * Math.PI * 2 * o.strokes) * 0.25;
}

/**
 * Oiling (BEATS.oilPass): a cloth wipes the assembled top in strokes along the grain, and a mask
 * target records where it has been: each texel knows when the cloth passed it and soaks in from
 * there, spreading slowly with a ragged, grain-stretched edge. The top boards read the mask through
 * the shared grain uniforms (uOilMask), so the oil darkens the colour, deepens the figure and
 * brings up a clearcoat sheen exactly where it has been. Recomputed from progress, so scrolling
 * back un-oils it exactly.
 */
export function OilPass({ tier }: { tier: Tier }) {
  const gl = useThree((s) => s.gl);
  const mask = useMemo(() => createMask(tier), [tier]);
  const cloth = useRef<Mesh>(null);
  const at = useMemo(() => ({ u: 0, v: 0 }), []);
  const geometry = useMemo(() => clothGeometry(), []);
  useEffect(() => {
    const u = grainWoodUniforms;
    const previous: Texture = u.uOilMask.value;
    u.uOilMask.value = mask.target.texture;
    return () => {
      u.uOilMask.value = previous;
      mask.target.dispose();
      mask.material.dispose();
      mask.geometry.dispose();
    };
  }, [mask]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useFrame(() => {
    const s = storyState.beats.oilPass;
    grainWoodUniforms.uOiled.value = s > 0 ? 1 : 0;
    // The frame is oiled over the same strokes (off-screen while the camera follows the cloth).
    for (const u of FRAME_UNIFORMS) u.uOiled.value = s;
    renderMask(gl, mask, s);
    applyCloth(cloth.current, s, at);
  });
  return (
    <mesh ref={cloth} geometry={geometry} visible={false} castShadow>
      <meshStandardMaterial color={c.colour} roughness={c.roughness} />
    </mesh>
  );
}
