/**
 * Loads the dive's photo textures (public/textures/forest/<name>-<width>.avif, built by
 * scripts/build-forest-plates.ts) once per tier and shares them: the forest plate uses all of
 * them, the workshop plank uses the board photo at the hand-over spot. Reference-counted: the last
 * release disposes the texture.
 */
import {
  ClampToEdgeWrapping,
  Color,
  LinearMipmapLinearFilter,
  SRGBColorSpace,
  type Texture,
  type Vector3,
} from 'three';
import { BitmapTextureLoader } from '@/three/loaders/BitmapTextureLoader';
import { uploadAsync } from '@/three/loaders/uploadQueue';
import { GRAIN_WOOD_PARAMS } from '@/scenes/grain/grainWood';
import { speciesMean } from '@/three/materials/woodGrain/scans';
import type { Tier } from '@/three/quality/tiers';
import { PLATES } from './config';
import manifest from './photo-manifest.json';

export type PhotoName = 'end' | 'macro' | 'board' | 'walkEnd';

const ANISOTROPY: Record<Tier, number> = { low: 2, medium: 4, high: 8 };

/** Width (px) of a photo's file for a tier. */
export function photoWidth(name: PhotoName, tier: Tier): number {
  return name === 'walkEnd' ? PLATES.walk.endStill[tier] : PLATES.photos.widths[name][tier];
}

const photoUrl = (name: PhotoName, tier: Tier) =>
  `/textures/forest/${name === 'walkEnd' ? 'walk-end' : name}-${photoWidth(name, tier)}.avif`;

/** Aspect (width / height) of a source photo. */
export function photoAspect(name: Exclude<PhotoName, 'walkEnd'>): number {
  const m = manifest[name];
  return m.width / m.height;
}

/** Mean linear colour of a source photo. */
export function photoMean(name: Exclude<PhotoName, 'walkEnd'>): readonly number[] {
  return manifest[name].mean;
}

const target = new Color();

/**
 * Tint (linear, per channel) that brings a photo's mean colour to the hero wood's, keeping
 * PLATES.photos.ownColour of its own: the three photos come from different logs and boards.
 */
export function photoTint(name: Exclude<PhotoName, 'walkEnd'>, out: Vector3): Vector3 {
  const mean = photoMean(name);
  speciesMean(GRAIN_WOOD_PARAMS, target);
  const k = 1 - PLATES.photos.ownColour;
  return out.set(
    1 + k * (target.r / Math.max(mean[0]!, 1e-4) - 1),
    1 + k * (target.g / Math.max(mean[1]!, 1e-4) - 1),
    1 + k * (target.b / Math.max(mean[2]!, 1e-4) - 1),
  );
}

interface Entry {
  promise: Promise<Texture>;
  texture: Texture | null;
  users: number;
  disposed: boolean;
}
const cache = new Map<string, Entry>();

/**
 * Starts (or joins) loading a photo; `onReady` gets the texture once it has loaded (right away if
 * it already has). Returns the release function.
 */
export function acquirePhoto(
  name: PhotoName,
  tier: Tier,
  onReady: (texture: Texture) => void,
): () => void {
  const key = photoUrl(name, tier);
  let entry = cache.get(key);
  if (!entry) {
    const e: Entry = {
      // Handed out only once streamed to the GPU: the plate binds it straight away.
      promise: new BitmapTextureLoader().loadAsync(key).then(async (t) => {
        t.colorSpace = SRGBColorSpace;
        t.wrapS = ClampToEdgeWrapping;
        t.wrapT = ClampToEdgeWrapping;
        t.minFilter = LinearMipmapLinearFilter;
        t.anisotropy = ANISOTROPY[tier];
        t.needsUpdate = true;
        if (!e.disposed) await uploadAsync(t);
        return t;
      }),
      texture: null,
      users: 0,
      disposed: false,
    };
    e.promise
      .then((t) => {
        if (e.disposed) t.dispose();
        else e.texture = t;
      })
      .catch((error: unknown) => {
        if (process.env.NODE_ENV !== 'production')
          console.info('[forest] photo not loaded', key, error);
      });
    cache.set(key, e);
    entry = e;
  }
  const e = entry;
  e.users += 1;
  let live = true;
  void e.promise.then(() => {
    if (live && e.texture) onReady(e.texture);
  });
  return () => {
    if (!live) return;
    live = false;
    e.users -= 1;
    if (e.users > 0) return;
    e.disposed = true;
    e.texture?.dispose();
    cache.delete(key);
  };
}
