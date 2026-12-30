'use client';

import { useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import {
  BoxGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DoubleSide,
  Matrix4,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  ShaderMaterial,
  SRGBColorSpace,
  type BufferGeometry,
  type Group,
  type InstancedMesh,
  type Material,
  type Mesh,
  type Texture,
} from 'three';
import { useAppStore } from '@/store/useAppStore';
import type { StagingPiece } from '@/content/schemas';
import {
  createWoodUniforms,
  presetForSpecies,
  useWoodGrain,
  WOOD_PRESETS,
  type WoodGrainParams,
} from '@/three/materials/woodGrain';
import { SHOWROOM } from './config';
import {
  FLOOR_Y,
  sizeOf,
  TABLE_LENGTH,
  TABLE_X,
  TABLE_Z,
  type Placement,
  type RoomPlan,
} from './layout';
import { cardGeometry, chairGeometry, merge, pieceGeometry } from './pieces';
import { photoCardTexture } from './photoCard';
import { pickables, type Pickable } from './inspect/geometry';
import { registerPiece } from './inspect/registry';
import { queueUpload } from '@/three/loaders/uploadQueue';
import { requestWarmup, worlds } from '@/three/post/worlds';
import { isTouchScreen } from '@/three/quality/touch';

/** Registers a piece's object for inspect mode while it is mounted. */
function usePickable(pick: Pickable | undefined, ref: RefObject<Group | null>) {
  useEffect(() => {
    if (!pick || !ref.current) return;
    return registerPiece(pick, ref.current);
  }, [pick, ref]);
}

const art = SHOWROOM.art;
const rug = SHOWROOM.rug;
const pd = SHOWROOM.pendant;

/** A stable 0..1 hash of a string, so each piece gets its own place in a log. */
function hash01(s: string, salt: number): number {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return ((h >>> 0) % 10000) / 10000;
}

/** Finished (oiled) wood of a product's species, cut from its own place in a log. */
function finishedWood(product: StagingPiece) {
  const params: WoodGrainParams = {
    ...WOOD_PRESETS[presetForSpecies(product.wood.species)],
    sliceRotation: 1,
    oiled: 1,
  };
  const s = product.slug;
  const offset = new Matrix4().makeTranslation(
    hash01(s, 1) * 0.6,
    hash01(s, 2) * 0.3 - 0.15,
    hash01(s, 3) * 2.5,
  );
  return { params, uniforms: createWoodUniforms(params, offset) };
}

/** A soft dark blob (a stand-in for baked contact shadows), one material for every blob. */
function createContactMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uColour: { value: new Color(SHOWROOM.contact.colour) },
      uOpacity: { value: SHOWROOM.contact.opacity },
    },
    vertexShader:
      'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 uColour; uniform float uOpacity; varying vec2 vUv;
void main(){ vec2 d = (vUv - 0.5) * 2.0; float a = 1.0 - smoothstep(0.0, 1.0, length(d)); gl_FragColor = vec4(uColour, a * a * uOpacity); }`,
  });
}

/** Contact blobs under every piece in the room (and the hero table in the first room), merged:
 *  one draw call. */
function contactGeometry(room: RoomPlan): BufferGeometry | null {
  const lift = 0.002;
  const blob = (sx: number, sz: number, x: number, z: number, rot = 0) => {
    const g = new PlaneGeometry(sx, sz);
    g.rotateX(-Math.PI / 2);
    g.rotateY(rot);
    g.translate(x, FLOOR_Y + lift, z);
    return g;
  };
  const parts: BufferGeometry[] = [];
  if (room.index === 0) parts.push(blob(1.3, TABLE_LENGTH + 0.4, TABLE_X, TABLE_Z));
  const chair = room.chairProduct ? sizeOf(room.chairProduct) : null;
  if (chair)
    for (const p of room.chairs)
      parts.push(blob(chair[0] * 1.5, chair[1] * 1.5, p.p[0], p.p[2], p.rotY));
  for (const p of room.placements) {
    const [w, d] = p.kind === 'card' ? [0.7, 0.45] : p.size;
    parts.push(blob(w * 1.15, d * 1.6, p.p[0], p.p[2], p.rotY));
  }
  return parts.length ? merge(parts) : null;
}

/** Linen rug: a woven field with a darker border (uv-based, no texture). */
function createRugMaterial(size: readonly [number, number]): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ color: rug.colour, roughness: rug.roughness });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uBorder = { value: new Color(rug.border) };
    shader.uniforms.uSize = { value: size };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vRugUv;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRugUv = uv;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform vec3 uBorder;\nuniform vec2 uSize;\nvarying vec2 vRugUv;',
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
vec2 m = min(vRugUv, 1.0 - vRugUv) * uSize;
float edge = min(m.x, m.y);
float band = smoothstep(0.06, 0.065, edge) * (1.0 - smoothstep(0.1, 0.105, edge));
vec2 weave = vRugUv * uSize * 260.0;
float w = 0.96 + 0.04 * sin(weave.x) * sin(weave.y);
diffuseColor.rgb = mix(diffuseColor.rgb, uBorder, band) * w;`,
      );
  };
  m.customProgramCacheKey = () => 'showroomRug';
  return m;
}

/** A soft abstract print: warm ground, pale sky, a low sun (drawn once into a canvas). */
function printTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 352;
  const g = canvas.getContext('2d')!;
  const sky = g.createLinearGradient(0, 0, 0, canvas.height);
  sky.addColorStop(0, art.top);
  sky.addColorStop(0.62, art.top);
  sky.addColorStop(0.64, art.bottom);
  sky.addColorStop(1, new Color(art.bottom).multiplyScalar(0.75).getStyle());
  g.fillStyle = sky;
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.fillStyle = new Color(art.bottom).lerp(new Color(art.top), 0.35).getStyle();
  g.beginPath();
  g.arc(canvas.width * 0.68, canvas.height * 0.5, canvas.height * 0.12, 0, Math.PI * 2);
  g.fill();
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  return t;
}

const scratch = new Object3D();

function placeChairs(mesh: InstancedMesh, room: RoomPlan): void {
  room.chairs.forEach((pose, i) => {
    scratch.position.set(...pose.p);
    scratch.rotation.set(0, pose.rotY, 0);
    scratch.updateMatrix();
    mesh.setMatrixAt(i, scratch.matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
}

/** Dining chairs around the room's table: one instanced draw call. */
function Chairs({
  room,
  product,
  picks,
}: {
  room: RoomPlan;
  product: StagingPiece;
  picks: readonly Pickable[];
}) {
  const geometry = useMemo(() => chairGeometry(sizeOf(product)), [product]);
  const wood = useMemo(() => finishedWood(product), [product]);
  const material = useWoodGrain(wood.params, wood.uniforms);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const mesh = useRef<InstancedMesh>(null);
  // Static placement, written once the mesh exists (and again if it is re-created).
  const placed = useRef<InstancedMesh | null>(null);
  useFrame(() => {
    if (mesh.current && placed.current !== mesh.current) {
      placeChairs(mesh.current, room);
      placed.current = mesh.current;
    }
  });
  useEffect(() => {
    const m = mesh.current;
    if (!m) return;
    const offs = picks.map((pick) => registerPiece(pick, m));
    return () => offs.forEach((off) => off());
  }, [picks]);
  return (
    <instancedMesh
      ref={mesh}
      args={[geometry, material, room.chairs.length]}
      castShadow
      receiveShadow
    />
  );
}

/** A product as its placeholder model: wood, plus seams, upholstery or bedding. */
function ModelPiece({ placement, pick }: { placement: Placement; pick?: Pickable }) {
  const { product, model, size } = placement;
  const group = useRef<Group>(null);
  usePickable(pick, group);
  const geo = useMemo(() => (model ? pieceGeometry(model, size) : null), [model, size]);
  const wood = useMemo(() => finishedWood(product), [product]);
  const woodMaterial = useWoodGrain(wood.params, wood.uniforms);
  const mats = useMemo(() => {
    const fabric = model?.kind === 'sofa' ? model.fabric : '#c9bfb1';
    const linen = model?.kind === 'bed' ? model.linen : '#ece6dc';
    const accent = model?.kind === 'bed' ? model.throw : '#a98b6c';
    return {
      seams: new MeshStandardMaterial({ color: '#2a1d14', roughness: 0.7 }),
      fabric: new MeshStandardMaterial({ color: fabric, roughness: SHOWROOM.sofa.roughness }),
      linen: new MeshStandardMaterial({ color: linen, roughness: 0.95 }),
      accent: new MeshStandardMaterial({ color: accent, roughness: 0.95 }),
    };
  }, [model]);
  useEffect(
    () => () => {
      if (geo) Object.values(geo).forEach((g: BufferGeometry | undefined) => g?.dispose());
      Object.values(mats).forEach((m) => m.dispose());
    },
    [geo, mats],
  );
  if (!geo) return null;
  return (
    <group ref={group} position={placement.p} rotation-y={placement.rotY}>
      <mesh geometry={geo.wood} material={woodMaterial} castShadow receiveShadow />
      {geo.seams && <mesh geometry={geo.seams} material={mats.seams} />}
      {geo.fabric && <mesh geometry={geo.fabric} material={mats.fabric} castShadow receiveShadow />}
      {geo.linen && <mesh geometry={geo.linen} material={mats.linen} castShadow receiveShadow />}
      {geo.accent && <mesh geometry={geo.accent} material={mats.accent} receiveShadow />}
    </group>
  );
}

/** A scanned piece's file for the tier (built by scripts/build-showroom.ts). */
export const scanUrl = (slug: string, low: boolean) =>
  `/models/showroom/${slug}${low ? '-low' : ''}.glb`;

/** Frees a loaded scan's GPU memory (and drops it from the loader cache). */
function disposeScan(root: Object3D, url: string): void {
  root.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry.dispose();
    for (const m of [mesh.material].flat() as Material[]) {
      for (const v of Object.values(m)) if (v && (v as Texture).isTexture) (v as Texture).dispose();
      m.dispose();
    }
  });
  useGLTF.clear(url);
}

/** A product as its real scanned piece (Poly Haven, CC0), at its own size: the scan's origin is
 *  the centre of its footprint on the floor, turned to face +z by the build. Lit by the room. */
function ScanPiece({ placement, pick }: { placement: Placement; pick?: Pickable }) {
  // The low set (1024 px maps) on the low tier and on touch screens (see isTouchScreen).
  const low = useAppStore((s) => s.tier === 'low') || isTouchScreen();
  const url = scanUrl(placement.product.slug, low);
  const gltf = useGLTF(url, false, true);
  const group = useRef<Group>(null);
  usePickable(pick, group);
  useEffect(() => {
    const root = gltf.scene;
    const textures: Texture[] = [];
    root.traverse((o) => {
      const mesh = o as Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material])
        for (const v of Object.values(m))
          if ((v as Texture | null)?.isTexture && !textures.includes(v as Texture))
            textures.push(v as Texture);
    });
    // A scan carries 3-6 maps of 2048 px: upload them one per frame, not all on its first frame,
    // and compile the room again with the piece in it (its first frame then waits on nothing).
    queueUpload(...textures);
    requestWarmup('showroom');
    return () => disposeScan(root, url);
  }, [gltf, url]);
  return (
    <group ref={group} position={placement.p} rotation-y={placement.rotY}>
      <primitive object={gltf.scene} />
    </group>
  );
}

/** A product without a model: a framed photo card on an easel, facing the room's best view. */
function CardPiece({
  placement,
  scale,
  pick,
}: {
  placement: Placement;
  scale: number;
  pick?: Pickable;
}) {
  const group = useRef<Group>(null);
  usePickable(pick, group);
  const geo = useMemo(() => cardGeometry(), []);
  const mats = useMemo(
    () => ({
      frame: new MeshStandardMaterial({ color: SHOWROOM.card.frameColour, roughness: 0.6 }),
      picture: new MeshStandardMaterial({
        map: photoCardTexture(placement.product, scale),
        roughness: 0.85,
      }),
    }),
    [placement.product, scale],
  );
  useEffect(
    () => () => {
      geo.frame.dispose();
      geo.picture.dispose();
      mats.picture.map?.dispose();
      mats.frame.dispose();
      mats.picture.dispose();
    },
    [geo, mats],
  );
  return (
    <group ref={group} position={placement.p} rotation-y={placement.rotY}>
      <mesh geometry={geo.frame} material={mats.frame} castShadow receiveShadow />
      <mesh geometry={geo.picture} material={mats.picture} receiveShadow />
    </group>
  );
}

/** The room's dressing: rug, pendant, a print on the back wall and the contact blobs. */
function Dressing({ room }: { room: RoomPlan }) {
  const geometries = useMemo(
    () => ({
      contact: contactGeometry(room),
      rug: room.rug ? new PlaneGeometry(room.rug.size[0], room.rug.size[1]) : null,
      art: new PlaneGeometry(art.size[0], art.size[1]),
      frame: new BoxGeometry(art.size[0] + art.frame * 2, art.size[1] + art.frame * 2, art.frame),
      shade: new CylinderGeometry(pd.radius * 0.18, pd.radius, pd.height, 48, 1, true),
      glow: new CylinderGeometry(pd.radius * 0.95, pd.radius * 0.95, 0.002, 48),
      cord: new CylinderGeometry(0.004, 0.004, 1, 6),
    }),
    [room],
  );
  const mats = useMemo(
    () => ({
      contact: createContactMaterial(),
      rug: createRugMaterial(room.rug?.size ?? [1, 1]),
      art: room.art ? new MeshStandardMaterial({ map: printTexture(), roughness: 0.9 }) : null,
      frame: new MeshStandardMaterial({ color: art.frameColour, roughness: 0.6 }),
      shade: new MeshStandardMaterial({ color: pd.colour, roughness: 0.5, side: DoubleSide }),
      glow: new MeshBasicMaterial({ color: new Color(pd.glow).multiplyScalar(pd.glowIntensity) }),
    }),
    [room],
  );
  useEffect(
    () => () => {
      Object.values(geometries).forEach((g) => g?.dispose());
      mats.art?.map?.dispose();
      Object.values(mats).forEach((m) => m?.dispose());
    },
    [geometries, mats],
  );
  const cordLength = room.pendant ? room.bounds.y1 - (room.pendant.p[1] + pd.height) : 0;
  return (
    <>
      {geometries.contact && (
        <mesh geometry={geometries.contact} material={mats.contact} renderOrder={1} />
      )}
      {room.rug && geometries.rug && (
        <mesh
          geometry={geometries.rug}
          material={mats.rug}
          position={[room.rug.p[0], FLOOR_Y + 0.004, room.rug.p[2]]}
          rotation-x={-Math.PI / 2}
          receiveShadow
        />
      )}
      {room.art && mats.art && (
        <group position={room.art.p}>
          <mesh geometry={geometries.frame} material={mats.frame} castShadow />
          <mesh geometry={geometries.art} material={mats.art} position-z={art.frame / 2 + 0.001} />
        </group>
      )}
      {room.pendant && (
        <group position={room.pendant.p}>
          <mesh
            geometry={geometries.shade}
            material={mats.shade}
            position-y={pd.height / 2}
            castShadow
          />
          <mesh geometry={geometries.glow} material={mats.glow} position-y={pd.height * 0.15} />
          <mesh
            geometry={geometries.cord}
            material={mats.frame}
            position-y={pd.height + cordLength / 2}
            scale-y={cordLength}
          />
        </group>
      )}
    </>
  );
}

/**
 * A room's furniture, from its plan: each product with a model as that model (sizes from
 * products.ts), dining chairs around the table, every other product as a photo card, and the
 * room's dressing. In the first room the table itself is the hero table (its own root).
 */
export function Furniture({ room, cardScale }: { room: RoomPlan; cardScale: number }) {
  const picks = useMemo(() => pickables(room), [room]);
  const bySlug = useMemo(() => new Map(picks.map((p) => [p.key, p])), [picks]);
  const chairPicks = useMemo(() => picks.filter((p) => p.kind === 'chair'), [picks]);
  // The hero table is the workshop's own table (its own root): picked up as a whole.
  useEffect(() => {
    const hero = picks.find((p) => p.kind === 'hero');
    const root = worlds.hero.root;
    if (!hero || !root) return;
    return registerPiece(hero, root);
  }, [picks]);
  return (
    <>
      {room.chairProduct && room.chairs.length > 0 && (
        <Chairs room={room} product={room.chairProduct} picks={chairPicks} />
      )}
      {room.placements.map((p) =>
        p.model?.kind === 'scan' ? (
          <ScanPiece key={p.product.slug} placement={p} pick={bySlug.get(p.product.slug)} />
        ) : p.kind === 'model' ? (
          <ModelPiece key={p.product.slug} placement={p} pick={bySlug.get(p.product.slug)} />
        ) : (
          <CardPiece
            key={p.product.slug}
            placement={p}
            scale={cardScale}
            pick={bySlug.get(p.product.slug)}
          />
        ),
      )}
      <Dressing room={room} />
    </>
  );
}
