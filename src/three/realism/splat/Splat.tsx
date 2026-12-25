'use client';

/**
 * <Splat id="tree_stump_01" />: a Gaussian splat (Spark, .spz) inside our R3F scene, next to
 * meshes: it depth-tests against them and writes depth, so DoF and fog-free sorting work.
 *
 * - Spark (~1 MB gzipped) is imported only when a <Splat> mounts: never in the initial bundle.
 * - The tier's file comes from the manifest (scripts/prepare-splat.ts), each within
 *   SPLAT.maxSplats[tier]; the sum over all mounted splats is checked against the same cap.
 * - One SparkRenderer per R3F scene, shared and refcounted; meshes and renderer are disposed on
 *   unmount (and on a tier change, when the other file loads).
 */
import { useThree } from '@react-three/fiber';
import { useEffect, useRef, type ReactNode } from 'react';
import type { Group, Scene, WebGLRenderer } from 'three';
import { useAppStore } from '@/store/useAppStore';
import type { Tier } from '@/three/quality/tiers';
import { MATCH } from '../config';
import { SPLAT } from './config';
import { splatManifestSchema, type SplatManifest } from './manifest';

type Spark = typeof import('@sparkjsdev/spark');
type SparkRendererT = InstanceType<Spark['SparkRenderer']>;

export interface SplatProps {
  /** Folder name under public/splats. */
  id: string;
  base?: string;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
  onLoad?: (info: { count: number; manifest: SplatManifest }) => void;
  children?: ReactNode;
}

/** Shared Spark renderers (one per scene) and the splats each scene is drawing. */
const shared = new Map<
  Scene,
  { spark: SparkRendererT; users: number; splats: Map<symbol, number> }
>();

let sparkModule: Promise<Spark> | null = null;
const loadSpark = () => (sparkModule ??= import('@sparkjsdev/spark'));

function acquireRenderer(spark: Spark, gl: WebGLRenderer, scene: Scene, tier: Tier) {
  let entry = shared.get(scene);
  if (!entry) {
    const r = SPLAT.renderer[tier];
    const renderer = new spark.SparkRenderer({
      renderer: gl,
      maxStdDev: r.maxStdDev,
      minAlpha: r.minAlpha,
      // Splats write depth so the shared DoF and motion blur see them like any other surface.
      depthWrite: true,
    });
    renderer.name = 'spark-renderer';
    scene.add(renderer);
    entry = { spark: renderer, users: 0, splats: new Map() };
    shared.set(scene, entry);
  }
  entry.users += 1;
  return entry;
}

function releaseRenderer(scene: Scene) {
  const entry = shared.get(scene);
  if (!entry) return;
  entry.users -= 1;
  if (entry.users > 0) return;
  scene.remove(entry.spark);
  (entry.spark as unknown as { dispose?: () => void }).dispose?.();
  shared.delete(scene);
}

const manifests = new Map<string, Promise<SplatManifest>>();
function loadManifest(url: string) {
  let p = manifests.get(url);
  if (!p) {
    p = fetch(url)
      .then((r) => {
        if (!r.ok) throw new Error(`splat manifest ${r.status}: ${url}`);
        return r.json();
      })
      .then((j) => splatManifestSchema.parse(j));
    manifests.set(url, p);
  }
  return p;
}

/** Display-space trims (MATCH.splat) as Spark's recolor: a uniform multiplier. */
function matchGain(): number {
  return 2 ** MATCH.splat.exposure;
}

export function Splat({
  id,
  base = '/splats',
  position,
  rotation,
  scale = 1,
  onLoad,
  children,
}: SplatProps) {
  const tier = useAppStore((s) => s.tier);
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const group = useRef<Group>(null);
  const onLoadRef = useRef(onLoad);
  useEffect(() => {
    onLoadRef.current = onLoad;
  }, [onLoad]);

  useEffect(() => {
    let cancelled = false;
    const key = Symbol(id);
    let mesh: { dispose: () => void; removeFromParent: () => void } | null = null;
    let acquired = false;
    (async () => {
      const [spark, manifest] = await Promise.all([
        loadSpark(),
        loadManifest(`${base}/${id}/manifest.json`),
      ]);
      if (cancelled || !group.current) return;
      const file = manifest.tiers[tier];
      const entry = acquireRenderer(spark, gl, scene, tier);
      acquired = true;
      entry.splats.set(key, file.count);
      let total = 0;
      for (const c of entry.splats.values()) total += c;
      if (total > SPLAT.maxSplats[tier] && process.env.NODE_ENV !== 'production') {
        console.info(
          `[splat] ${total} splats on screen, over the ${tier} cap ${SPLAT.maxSplats[tier]}`,
        );
      }
      const m = new spark.SplatMesh({ url: `${base}/${id}/${file.file}` });
      m.recolor.setScalar(matchGain());
      await m.initialized;
      if (cancelled) {
        m.dispose();
        return;
      }
      group.current.add(m);
      mesh = m;
      onLoadRef.current?.({ count: file.count, manifest });
    })().catch((error: unknown) => {
      if (process.env.NODE_ENV !== 'production') console.info('[splat] not loaded:', error);
    });
    return () => {
      cancelled = true;
      if (mesh) {
        mesh.removeFromParent();
        mesh.dispose();
      }
      if (acquired) {
        shared.get(scene)?.splats.delete(key);
        releaseRenderer(scene);
      }
    };
  }, [id, base, tier, gl, scene]);

  return (
    <group ref={group} position={position} rotation={rotation} scale={scale}>
      {children}
    </group>
  );
}
