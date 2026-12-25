'use client';

import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import {
  Color,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  Object3D,
  PlaneGeometry,
  Quaternion,
  Vector3,
} from 'three';
import { createBarkMaterial } from './barkMaterial';
import { applyFogGlow } from './fogGlow';
import { FOREST, type ForestTierConfig } from './config';
import { placeCards, placeTrees, type CardPlacement, type TreePlacement } from './layout';
import { createTrunkGeometry, TRUNK_REFERENCE } from './trunkGeometry';

/** Seed offset per trunk variant, so each variant has its own bend, roots and ridges. */
const VARIANT_SEED_STEP = 101;

function TrunkBatch({
  trees,
  variant,
  material,
}: {
  trees: TreePlacement[];
  variant: number;
  material: ReturnType<typeof createBarkMaterial>;
}) {
  const ref = useRef<InstancedMesh>(null);
  const geometry = useMemo(
    () =>
      createTrunkGeometry({
        ...TRUNK_REFERENCE,
        seed: FOREST.seed + (variant + 1) * VARIANT_SEED_STEP,
      }),
    [variant],
  );
  useEffect(() => () => geometry.dispose(), [geometry]);

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const dummy = new Object3D();
    trees.forEach((t, i) => {
      dummy.position.set(t.x, t.y, t.z);
      dummy.rotation.set(t.leanX, t.rotY, t.leanZ);
      const s = t.radius / TRUNK_REFERENCE.radius;
      dummy.scale.set(s, t.height / TRUNK_REFERENCE.height, s);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [trees]);

  if (trees.length === 0) return null;
  return (
    <instancedMesh
      ref={ref}
      args={[geometry, material, trees.length]}
      castShadow
      receiveShadow
      frustumCulled
    />
  );
}

/** Far trunk silhouettes: one batch of camera-facing cards shaded in the vertex/fragment shader. */
function createCardMaterial(): MeshBasicMaterial {
  const material = new MeshBasicMaterial({ color: new Color(FOREST.cards.colour) });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec2 vCard;\nvarying vec3 vCardView;',
      )
      .replace(
        '#include <project_vertex>',
        `vCard = vec2(transformed.x + 0.5, transformed.y);
// Cylindrical billboard: the card's centre line comes from the instance, its width faces the camera.
vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(0.0, transformed.y, 0.0, 1.0);
mvPosition.x += transformed.x * length(instanceMatrix[0].xyz);
vCardView = mvPosition.xyz;
gl_Position = projectionMatrix * mvPosition;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec2 vCard;\nvarying vec3 vCardView;',
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
// Tapering trunk with a little root flare; everything outside the silhouette is discarded.
float halfW = 0.5 * (1.0 - 0.3 * vCard.y) + 0.35 * exp(-vCard.y * 40.0);
float edge = abs(vCard.x - 0.5) / halfW;
if (edge > 1.0) discard;
diffuseColor.rgb *= 0.8 + 0.2 * (1.0 - edge * edge);`,
      );
    applyFogGlow(shader, 'vCardView');
  };
  material.customProgramCacheKey = () => 'forestCard';
  return material;
}

function Cards({ cards }: { cards: CardPlacement[] }) {
  const ref = useRef<InstancedMesh>(null);
  const geometry = useMemo(() => new PlaneGeometry(1, 1).translate(0, 0.5, 0), []);
  const material = useMemo(() => createCardMaterial(), []);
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
    const m = new Matrix4();
    const q = new Quaternion();
    const p = new Vector3();
    const s = new Vector3();
    cards.forEach((c, i) => {
      p.set(c.x, c.y, c.z);
      s.set(c.width, FOREST.cards.height, 1);
      m.compose(p, q, s);
      mesh.setMatrixAt(i, m);
    });
    mesh.instanceMatrix.needsUpdate = true;
    // Billboarding happens in the shader, so the CPU bounds would be wrong; the batch is small.
    mesh.frustumCulled = false;
  }, [cards]);

  if (cards.length === 0) return null;
  return <instancedMesh ref={ref} args={[geometry, material, cards.length]} />;
}

/** All standing trunks except the hero, plus far cards. Placement is fixed: nothing pops. */
export function Trees({ tier }: { tier: ForestTierConfig }) {
  const trees = useMemo(() => placeTrees(tier), [tier]);
  const cards = useMemo(() => placeCards(tier), [tier]);
  const material = useMemo(() => createBarkMaterial(tier.detail), [tier.detail]);
  useEffect(() => () => material.dispose(), [material]);

  const byVariant = useMemo(() => {
    const groups: TreePlacement[][] = Array.from({ length: FOREST.trees.variants }, () => []);
    for (const t of trees) groups[t.variant]!.push(t);
    return groups;
  }, [trees]);

  return (
    <>
      {byVariant.map((group, v) => (
        <TrunkBatch key={v} trees={group} variant={v} material={material} />
      ))}
      <Cards cards={cards} />
    </>
  );
}
