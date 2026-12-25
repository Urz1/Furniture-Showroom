'use client';

import { useEffect, useMemo } from 'react';
import { Color, MeshStandardMaterial, PlaneGeometry } from 'three';
import { FOREST, type ForestTierConfig } from './config';
import { applyFogGlow } from './fogGlow';
import { noiseGlsl, perturbNormalGlsl } from './glsl';
import { groundHeight } from './layout';

/** The floor is centred between the start of the walk and the hero, so fog eats every edge. */
const GROUND_CENTRE_Z = (FOREST.trees.z[0] + FOREST.trees.z[1]) / 2;

function createGroundGeometry(): PlaneGeometry {
  const g = FOREST.ground;
  const geometry = new PlaneGeometry(g.size, g.size, g.segments, g.segments);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, 0, GROUND_CENTRE_Z);
  const pos = geometry.attributes.position!;
  for (let i = 0; i < pos.count; i++) pos.setY(i, groundHeight(pos.getX(i), pos.getZ(i)));
  pos.needsUpdate = true;
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

function createGroundMaterial(detail: boolean): MeshStandardMaterial {
  const g = FOREST.ground;
  const material = new MeshStandardMaterial({ color: 0xffffff, roughness: g.roughness });
  const uniforms = {
    uSoil: { value: new Color(g.soil) },
    uLitter: { value: new Color(g.litter) },
    uLeaf: { value: new Color(g.leaf) },
    uMoss: { value: new Color(g.moss) },
    uMossFreq: { value: g.mossFreq },
    uLeafFreq: { value: g.leafFreq },
    uGroundBump: { value: g.bump },
    uPath: {
      value: [FOREST.path.amplitude, FOREST.path.frequency, FOREST.hero.z, FOREST.path.halfWidth],
    },
  };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGround;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGround = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
${detail ? '#define GROUND_DETAIL' : ''}
uniform vec3 uSoil;
uniform vec3 uLitter;
uniform vec3 uLeaf;
uniform vec3 uMoss;
uniform float uMossFreq;
uniform float uLeafFreq;
uniform float uGroundBump;
uniform float uPath[4];
varying vec3 vGround;
${noiseGlsl}
${perturbNormalGlsl}
float patch2(vec2 p) { return 0.5 + 0.5 * wg_snoise(vec3(p * 0.9, 13.0)); }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
vec2 gp = vGround.xz;
// Trodden path: same centre line as layout.ts pathX().
float pathX = uPath[0] * sin((gp.y - uPath[2]) * uPath[1]);
float pd = (gp.x - pathX) / uPath[3];
float trodden = exp(-pd * pd);
float floorPatch = wg_snoise(vec3(gp * 1.3, 0.0));
vec3 floorCol = mix(uSoil, uLitter, smoothstep(-0.5, 0.5, floorPatch));
float mossN = wg_snoise(vec3(gp * uMossFreq, 3.0));
float moss = smoothstep(0.15, 0.65, mossN) * (1.0 - trodden);
float groundH = 0.3 * floorPatch + 0.5 * moss;
#ifdef GROUND_DETAIL
  // Domain-warped, so fallen leaves read as scattered irregular shapes, not dots.
  vec2 warp = vec2(wg_snoise(vec3(gp * 2.3, 1.0)), wg_snoise(vec3(gp * 2.3, 5.0)));
  float leafN = wg_snoise(vec3(gp * uLeafFreq + warp * 1.6, 7.0)) * (0.6 + 0.4 * patch2(gp));
  float leaf = smoothstep(0.35, 0.75, leafN) * (1.0 - moss) * (1.0 - 0.7 * trodden);
  float fine = wg_snoise(vec3(gp * 23.0, 11.0));
  floorCol = mix(floorCol, uLeaf, leaf * 0.45);
  floorCol *= 0.9 + 0.1 * fine;
  groundH += 0.6 * leaf + 0.15 * fine;
#endif
floorCol = mix(floorCol, uMoss, moss);
floorCol = mix(floorCol, uSoil * 0.8, trodden * 0.85);
diffuseColor.rgb = floorCol;`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
#ifdef GROUND_DETAIL
  normal = fr_perturbNormal(-vViewPosition, normal, groundH * uGroundBump, faceDirection);
#endif`,
      );
    applyFogGlow(shader, '-vViewPosition');
  };
  material.customProgramCacheKey = () => `forestGround:${detail ? 1 : 0}`;
  return material;
}

/** Forest floor: soil, leaf litter and moss, with the trodden path through it. */
export function Ground({ tier }: { tier: ForestTierConfig }) {
  const geometry = useMemo(() => createGroundGeometry(), []);
  const material = useMemo(() => createGroundMaterial(tier.detail), [tier.detail]);
  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material],
  );
  return <mesh geometry={geometry} material={material} receiveShadow />;
}
