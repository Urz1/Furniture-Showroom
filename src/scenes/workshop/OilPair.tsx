'use client';

/**
 * The oil pass in photographs: one real board shot dry and then oiled, from the same tripod
 * position under the same light (shot list: docs/shots/oil-board.md), laid over the table top.
 * The cloth's oil mask blends between the two photographs (scans.glsl.ts uTopDry / uTopOiled), so
 * every oiled pixel is a photo of oiled wood.
 *
 * The pair is built by scripts/build-workshop-set.ts into public/textures/workshop/oil/ once the
 * photos are in assets-src/photos/own_oil_board/. Until then oil-manifest.json says so and the
 * top keeps the scanned wood with the shader's oil (nothing loads, nothing changes).
 */
import { useFrame } from '@react-three/fiber';
import { useEffect } from 'react';
import { SRGBColorSpace, type Texture } from 'three';
import { BitmapTextureLoader } from '@/three/loaders/BitmapTextureLoader';
import { uploadAsync } from '@/three/loaders/uploadQueue';
import { z } from 'zod';
import { grainWoodUniforms } from '@/scenes/grain/grainWood';
import { useAppStore } from '@/store/useAppStore';
import { storyState } from '@/story/storyState';
import type { Tier } from '@/three/quality/tiers';
import { WORKSHOP } from './config';
import { TABLE_SIZE } from './layout';
import manifest from './oil-manifest.json';
import { TOP_DEPTH } from './table';

const BASE = '/textures/workshop/oil';
/** Written by scripts/build-workshop-set.ts: whether the pair exists, and how it is laid out. */
const manifestSchema = z.discriminatedUnion('present', [
  z.object({ present: z.literal(false) }),
  z.object({
    present: z.literal(true),
    /** Metres the photos cover across and along the grain. */
    metres: z.tuple([z.number().positive(), z.number().positive()]),
    /** Width (px) per tier; files are dry-<w>.avif and oiled-<w>.avif. */
    widths: z.object({ low: z.number(), medium: z.number(), high: z.number() }),
  }),
]);
const MANIFEST = manifestSchema.parse(manifest);

/** Whether a pair is loaded (module level: one table at a time). */
const active = { ready: false };

const smooth = (t: number) => t * t * (3 - 2 * t);
const clamp01 = (t: number) => Math.min(Math.max(t, 0), 1);

/**
 * How much the photo pair shows: it takes over the top while the top boards seat (inside the
 * assembly, where the eye follows the motion), and stays for the oil pass and the table macro.
 */
function pairMix(): number {
  const [a, b] = WORKSHOP.oilPair.fadeIn;
  return smooth(clamp01((storyState.beats.lockJoints - a) / (b - a)));
}

function load(tier: Tier, onReady: (dry: Texture, oiled: Texture) => void): () => void {
  let alive = true;
  let textures: Texture[] = [];
  const m = MANIFEST;
  if (!m.present) return () => {};
  Promise.resolve()
    .then(async () => {
      const w = m.widths[tier];
      const loader = new BitmapTextureLoader();
      textures = await Promise.all([
        loader.loadAsync(`${BASE}/dry-${w}.avif`),
        loader.loadAsync(`${BASE}/oiled-${w}.avif`),
      ]);
      if (!alive) return textures.forEach((t) => t.dispose());
      for (const t of textures) {
        t.colorSpace = SRGBColorSpace;
        t.anisotropy = 8;
      }
      await uploadAsync(...textures);
      if (!alive) return;
      grainWoodUniforms.uTopPhotoMetres.value.set(m.metres[0], m.metres[1]);
      onReady(textures[0]!, textures[1]!);
    })
    .catch((error: unknown) => {
      // Unreadable: the scanned wood and the shader oil carry on (debug console only).
      if (process.env.NODE_ENV !== 'production') console.info('Oil photo pair unavailable', error);
    });
  return () => {
    alive = false;
    textures.forEach((t) => t.dispose());
  };
}

export function OilPair() {
  const tier = useAppStore((s) => s.tier);
  useEffect(() => {
    const u = grainWoodUniforms;
    u.uTopSize.value.set(TOP_DEPTH, TABLE_SIZE.length);
    const release = load(tier, (dry, oiled) => {
      u.uTopDry.value = dry;
      u.uTopOiled.value = oiled;
      active.ready = true;
    });
    return () => {
      release();
      active.ready = false;
      u.uTopPairMix.value = 0;
    };
  }, [tier]);
  useFrame(() => {
    grainWoodUniforms.uTopPairMix.value = active.ready ? pairMix() : 0;
  });
  return null;
}
